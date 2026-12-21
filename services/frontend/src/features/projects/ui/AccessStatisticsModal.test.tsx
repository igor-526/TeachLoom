import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppProviders } from "@/app/AppProviders";
import { formatDateTime } from "@/lib/date";
import type { ProjectAccessSessionsDto } from "@/types/api/accessSession";
import * as service from "../services/accessSessions";
import { AccessSessionTooltip, AccessSessionsChart } from "./AccessSessionsChart";
import { AccessStatisticsModal } from "./AccessStatisticsModal";

const NOW = new Date(2026, 11, 21, 12, 0);

const SESSION_1 = {
  id: "s1",
  started_at: "2026-12-20T07:00:00Z",
  last_seen_at: "2026-12-20T08:05:00Z",
  duration_seconds: 3900,
  first_ip: "10.0.0.1",
  last_ip: "10.0.0.2",
  user_agent: "Mozilla/5.0 (X11; Linux x86_64)",
  ping_count: 66,
};

const SESSION_2 = {
  ...SESSION_1,
  id: "s2",
  started_at: "2026-12-21T06:00:00Z",
  last_seen_at: "2026-12-21T06:00:00Z",
  duration_seconds: 0,
  first_ip: "10.0.0.3",
  last_ip: "10.0.0.3",
  user_agent: null,
  ping_count: 1,
};

const SESSION_3 = {
  ...SESSION_1,
  id: "s3",
  started_at: "2026-12-18T09:00:00Z",
  last_seen_at: "2026-12-18T09:20:00Z",
  duration_seconds: 1200,
};

const ROWS: ProjectAccessSessionsDto[] = [
  {
    access_id: "a1",
    access_name: "Группа 1",
    access_created_at: "2026-12-10T10:00:00Z",
    sessions: [SESSION_1, SESSION_2],
  },
  {
    access_id: "a2",
    access_name: null,
    access_created_at: "2026-12-11T10:00:00Z",
    sessions: [SESSION_3],
  },
];

function renderModal() {
  return render(
    <AppProviders>
      <AccessStatisticsModal
        open
        projectName="alpha"
        projectTitle="Проект Альфа"
        onClose={vi.fn()}
      />
    </AppProviders>,
  );
}

describe("AccessStatisticsModal", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("запрашивает период по умолчанию, показывает загрузку и диаграмму", async () => {
    let resolve!: (rows: ProjectAccessSessionsDto[]) => void;
    const spy = vi.spyOn(service, "listAccessSessions").mockImplementation(
      () =>
        new Promise<ProjectAccessSessionsDto[]>((r) => {
          resolve = r;
        }),
    );

    renderModal();
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("Статистика: Проект Альфа");
    expect(within(dialog).getByRole("status", { name: "Загрузка статистики" })).toBeInTheDocument();
    expect(spy).toHaveBeenCalledWith(
      "alpha",
      new Date(2026, 11, 15),
      new Date(2026, 11, 22),
      expect.any(AbortSignal),
    );
    expect(within(dialog).getByDisplayValue("15.12.2026")).toBeInTheDocument();
    expect(within(dialog).getByDisplayValue("21.12.2026")).toBeInTheDocument();

    resolve(ROWS);
    expect(await within(dialog).findByTestId("access-sessions-chart")).toBeInTheDocument();
    expect(within(dialog).queryByText("За выбранный период посещений нет")).toBeNull();
  });

  it("показывает пустое состояние", async () => {
    vi.spyOn(service, "listAccessSessions").mockResolvedValue([]);

    renderModal();
    expect(
      await screen.findByText("За выбранный период посещений нет"),
    ).toBeInTheDocument();
  });

  it("показывает ошибку и повторяет запрос по «Повторить»", async () => {
    const user = userEvent.setup();
    const spy = vi
      .spyOn(service, "listAccessSessions")
      .mockRejectedValueOnce(new Error("сбой"))
      .mockResolvedValueOnce([]);

    renderModal();
    const retry = await screen.findByRole("button", { name: "Повторить" });
    expect(retry.closest(".ant-alert")).toHaveAttribute("role", "alert");
    await user.click(retry);
    expect(
      await screen.findByText("За выбранный период посещений нет"),
    ).toBeInTheDocument();
    expect(spy).toHaveBeenCalledTimes(2);
  });
});

describe("AccessSessionsChart", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("рисует строку на ссылку и полосу на каждую сессию", async () => {
    const period = {
      from: new Date("2026-12-15T00:00:00Z"),
      to: new Date("2026-12-22T00:00:00Z"),
    };
    const { container } = render(
      <AccessSessionsChart rows={ROWS} period={period} width={800} />,
    );

    await waitFor(() =>
      expect(container.querySelectorAll(".recharts-bar-rectangle")).toHaveLength(3),
    );
    const ticks = Array.from(
      container.querySelectorAll("[class*='yAxis'] .recharts-cartesian-axis-tick-value"),
    ).map((tick) => tick.textContent);
    expect(ticks).toEqual([
      "Группа 1",
      `Без названия (${formatDateTime(ROWS[1]!.access_created_at)})`,
    ]);
  });

  it("подсказка показывает наименование, время, длительность, IP и User-Agent", () => {
    const { rerender } = render(
      <AccessSessionTooltip
        bar={{
          key: "s1",
          rowKey: "a1",
          rowLabel: "Группа 1",
          range: [0, 1],
          session: SESSION_1,
        }}
      />,
    );
    const tooltip = screen.getByTestId("access-session-tooltip");
    expect(tooltip).toHaveTextContent("Группа 1");
    expect(tooltip).toHaveTextContent(`Начало: ${formatDateTime(SESSION_1.started_at)}`);
    expect(tooltip).toHaveTextContent(`Конец: ${formatDateTime(SESSION_1.last_seen_at)}`);
    expect(tooltip).toHaveTextContent("Длительность: 1 ч 5 мин");
    expect(tooltip).toHaveTextContent("IP: 10.0.0.1 → 10.0.0.2");
    expect(tooltip).toHaveTextContent("User-Agent: Mozilla/5.0 (X11; Linux x86_64)");

    rerender(
      <AccessSessionTooltip
        bar={{
          key: "s2",
          rowKey: "a1",
          rowLabel: "Группа 1",
          range: [0, 1],
          session: SESSION_2,
        }}
      />,
    );
    const single = screen.getByTestId("access-session-tooltip");
    expect(single).toHaveTextContent("Длительность: меньше минуты");
    expect(single).toHaveTextContent("IP: 10.0.0.3");
    expect(single).toHaveTextContent("User-Agent: —");

    rerender(<AccessSessionTooltip bar={undefined} />);
    expect(screen.queryByTestId("access-session-tooltip")).toBeNull();
  });
});
