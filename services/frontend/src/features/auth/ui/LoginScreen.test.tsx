import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiClientError } from "@/api";
import type { AuthContextValue } from "@/types/api/auth";
import { LoginScreen } from "./LoginScreen";

const mockUseAuth = vi.fn<() => AuthContextValue>();

vi.mock("../hooks/useAuth", () => ({
  useAuth: () => mockUseAuth(),
}));

describe("LoginScreen", () => {
  const login = vi.fn<(password: string) => Promise<void>>();

  beforeEach(() => {
    login.mockReset();
    mockUseAuth.mockReturnValue({
      phase: "unauthenticated",
      enabled: true,
      error: null,
      login,
      logout: vi.fn(),
      retry: vi.fn(),
    });
  });

  it("рендерит форму только с полем пароля и кнопкой «Войти»", () => {
    render(<LoginScreen />);

    expect(screen.getByLabelText("Пароль")).toBeInTheDocument();
    expect(screen.queryByLabelText(/логин/i)).not.toBeInTheDocument();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Войти" })).toBeInTheDocument();
  });

  it("не отправляет пустую форму и показывает валидацию", async () => {
    const user = userEvent.setup();
    render(<LoginScreen />);

    await user.click(screen.getByRole("button", { name: "Войти" }));

    expect(await screen.findByText("Введите пароль")).toBeInTheDocument();
    expect(login).not.toHaveBeenCalled();
  });

  it("отправляет введённый пароль через login", async () => {
    const user = userEvent.setup();
    login.mockResolvedValueOnce(undefined);
    render(<LoginScreen />);

    await user.type(screen.getByLabelText("Пароль"), "secret-123");
    await user.click(screen.getByRole("button", { name: "Войти" }));

    await waitFor(() => {
      expect(login).toHaveBeenCalledWith("secret-123");
    });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("показывает inline Alert с detail при ошибке входа", async () => {
    const user = userEvent.setup();
    login.mockRejectedValueOnce(new ApiClientError(401, "Неверный пароль"));
    render(<LoginScreen />);

    await user.type(screen.getByLabelText("Пароль"), "wrong");
    await user.click(screen.getByRole("button", { name: "Войти" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Неверный пароль");
  });
});
