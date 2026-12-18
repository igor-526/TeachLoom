import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AppProviders } from "@/app/AppProviders";
import type { ProjectAccessDto } from "@/types/api/projectAccess";
import { ApiClientError } from "@/api";
import * as service from "../services/projectAccess";
import { ShareProjectModal } from "./ShareProjectModal";

const CREATED: ProjectAccessDto = {
  id: "acc-1",
  project_name: "alpha",
  name: "10А",
  url: "https://slides.example.com/alpha/?token=secret123",
  created_at: "2026-12-18T10:00:00Z",
  expires_at: "2026-12-19T10:00:00Z",
};

describe("ShareProjectModal", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("переключает 7 ярлыков длительности, создаёт ссылку и копирует её на шаге 2", async () => {
    const user = userEvent.setup();
    const onCreate = vi.fn().mockResolvedValue(CREATED);
    const onClose = vi.fn();
    vi.spyOn(service, "copyTextToClipboard").mockResolvedValue(true);

    const { rerender } = render(
      <AppProviders>
        <ShareProjectModal
          open
          projectTitle="Альфа"
          onClose={onClose}
          onCreateAccess={onCreate}
        />
      </AppProviders>,
    );

    const durationInput = screen.getByLabelText("Длительность (часов)");
    for (const [label, expected] of [
      ["2 часа", "2"],
      ["сутки", "24"],
      ["2 суток", "48"],
      ["неделя", "168"],
      ["2 недели", "336"],
      ["месяц", "720"],
      ["навсегда", ""],
    ] as const) {
      await user.click(screen.getByRole("button", { name: label }));
      expect(durationInput).toHaveValue(expected);
    }

    await user.type(screen.getByLabelText("Наименование"), "  10А  ");
    await user.click(screen.getByRole("button", { name: "сутки" }));
    await user.click(screen.getByRole("button", { name: "Поделиться" }));

    expect(onCreate).toHaveBeenCalledWith({ name: "10А", duration_hours: 24 });

    const urlInput = await screen.findByLabelText("Ссылка для доступа");
    expect(urlInput).toHaveAttribute("readonly");
    expect(urlInput).toHaveValue(CREATED.url);

    await user.click(screen.getByRole("button", { name: /Скопировать/ }));
    expect(service.copyTextToClipboard).toHaveBeenCalledWith(CREATED.url);
    expect(await screen.findByText("Ссылка скопирована")).toBeInTheDocument();

    // Повторное открытие сбрасывает форму на шаг 1.
    rerender(
      <AppProviders>
        <ShareProjectModal
          open={false}
          projectTitle="Альфа"
          onClose={onClose}
          onCreateAccess={onCreate}
        />
      </AppProviders>,
    );
    rerender(
      <AppProviders>
        <ShareProjectModal
          open
          projectTitle="Альфа"
          onClose={onClose}
          onCreateAccess={onCreate}
        />
      </AppProviders>,
    );
    expect(await screen.findByLabelText("Наименование")).toHaveValue("");
  });

  it("остаётся на шаге 1 и сохраняет введённые данные при ошибке", async () => {
    const user = userEvent.setup();
    const onCreate = vi
      .fn()
      .mockRejectedValue(new ApiClientError(400, "Неверная длительность"));

    render(
      <AppProviders>
        <ShareProjectModal
          open
          projectTitle="Альфа"
          onClose={vi.fn()}
          onCreateAccess={onCreate}
        />
      </AppProviders>,
    );

    await user.type(screen.getByLabelText("Наименование"), "Тест");
    await user.click(screen.getByRole("button", { name: "Поделиться" }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("Неверная длительность");
    });
    expect(screen.getByLabelText("Наименование")).toHaveValue("Тест");
  });
});
