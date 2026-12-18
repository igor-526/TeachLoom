import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AppProviders } from "@/app/AppProviders";
import { formatDateTime } from "@/lib/date";
import type { ProjectAccessDto } from "@/types/api/projectAccess";
import * as service from "../services/projectAccess";
import { ProjectAccessesDrawer } from "./ProjectAccessesDrawer";

const ACCESSES: ProjectAccessDto[] = [
  {
    id: "1",
    project_name: "alpha",
    name: "Группа 1",
    url: "https://slides.example.com/alpha/?token=t1",
    created_at: "2026-12-18T10:00:00Z",
    expires_at: "2026-12-19T10:00:00Z",
  },
  {
    id: "2",
    project_name: "alpha",
    name: null,
    url: "https://slides.example.com/alpha/?token=t2",
    created_at: "2026-12-17T10:00:00Z",
    expires_at: null,
  },
];

describe("ProjectAccessesDrawer", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("рендерит 4 колонки, «—», «Бессрочно», копирование и удаление с подтверждением", async () => {
    const user = userEvent.setup();
    const onDelete = vi.fn().mockResolvedValue(undefined);
    vi.spyOn(service, "copyTextToClipboard").mockResolvedValue(true);

    render(
      <AppProviders>
        <ProjectAccessesDrawer
          open
          projectTitle="Альфа"
          accesses={ACCESSES}
          loading={false}
          error={null}
          onClose={vi.fn()}
          onReload={vi.fn()}
          onDelete={onDelete}
        />
      </AppProviders>,
    );

    const dialog = await screen.findByRole("dialog");
    expect(dialog.closest(".ant-drawer")).toHaveClass("ant-drawer-right");
    const wrapper = dialog.closest(".ant-drawer-content-wrapper") ?? dialog;
    expect(getComputedStyle(wrapper).width).toBe("50%");

    const headers = within(dialog).getAllByRole("columnheader");
    expect(headers.map((h) => h.textContent?.trim())).toEqual([
      "Наименование",
      "Выдан",
      "Действителен до",
      "Действия",
    ]);

    expect(within(dialog).getByText("Группа 1")).toBeInTheDocument();
    expect(within(dialog).getByText("—")).toBeInTheDocument();
    expect(within(dialog).getByText("Бессрочно")).toBeInTheDocument();
    expect(within(dialog).getByText(formatDateTime(ACCESSES[0]!.created_at))).toBeInTheDocument();
    expect(within(dialog).getByText(formatDateTime(ACCESSES[0]!.expires_at!))).toBeInTheDocument();

    const copyButtons = within(dialog).getAllByRole("button", {
      name: "Скопировать ссылку",
    });
    await user.click(copyButtons[0]!);
    expect(service.copyTextToClipboard).toHaveBeenCalledWith(ACCESSES[0]!.url);

    // Удаление: отмена не вызывает onDelete.
    const deleteButtons = within(dialog).getAllByRole("button", {
      name: "Удалить",
    });
    expect(deleteButtons[0]).toHaveClass("ant-btn-dangerous");
    await user.click(deleteButtons[0]!);
    const confirmCancel = await screen.findByRole("button", { name: "Отмена" });
    await user.click(confirmCancel);
    expect(onDelete).not.toHaveBeenCalled();

    // Подтверждение вызывает onDelete.
    await user.click(deleteButtons[0]!);
    await waitFor(() => {
      const titles = document.querySelectorAll(".ant-modal-confirm-title");
      expect(titles.length).toBeGreaterThanOrEqual(2);
    });
    const confirmModals = document.querySelectorAll(".ant-modal-confirm");
    const modalRoot = confirmModals[confirmModals.length - 1] as HTMLElement;
    await user.click(within(modalRoot).getByRole("button", { name: "Удалить" }));
    await waitFor(() => expect(onDelete).toHaveBeenCalledWith("1"));
  });

  it("показывает пустое состояние и состояние ошибки с кнопкой «Повторить»", async () => {
    const user = userEvent.setup();
    const onReload = vi.fn();

    const { rerender } = render(
      <AppProviders>
        <ProjectAccessesDrawer
          open
          projectTitle="Альфа"
          accesses={[]}
          loading={false}
          error={null}
          onClose={vi.fn()}
          onReload={onReload}
          onDelete={vi.fn()}
        />
      </AppProviders>,
    );
    expect(await screen.findByText("Активных доступов нет")).toBeInTheDocument();

    rerender(
      <AppProviders>
        <ProjectAccessesDrawer
          open
          projectTitle="Альфа"
          accesses={[]}
          loading={false}
          error="Ошибка загрузки"
          onClose={vi.fn()}
          onReload={onReload}
          onDelete={vi.fn()}
        />
      </AppProviders>,
    );
    expect(await screen.findByRole("alert")).toHaveTextContent("Ошибка загрузки");
    await user.click(screen.getByRole("button", { name: "Повторить" }));
    expect(onReload).toHaveBeenCalledTimes(1);
  });
});
