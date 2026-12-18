import { render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthContextValue } from "@/types/api/auth";
import { AuthGate } from "./AuthGate";

const mockReplace = vi.fn();
const mockUsePathname = vi.fn<() => string>();
const mockUseAuth = vi.fn<() => AuthContextValue>();

vi.mock("next/navigation", () => ({
  usePathname: () => mockUsePathname(),
  useRouter: () => ({ replace: mockReplace }),
}));

vi.mock("../hooks/useAuth", () => ({
  useAuth: () => mockUseAuth(),
}));

function TestLayout({
  actions,
  children,
}: {
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div data-testid="test-layout">
      <div data-testid="test-layout-actions">{actions}</div>
      <div data-testid="test-layout-children">{children}</div>
    </div>
  );
}

describe("AuthGate", () => {
  const retry = vi.fn();
  const logout = vi.fn<() => Promise<void>>();

  beforeEach(() => {
    mockReplace.mockReset();
    retry.mockReset();
    logout.mockReset();
    logout.mockResolvedValue(undefined);
    mockUsePathname.mockReturnValue("/");
  });

  it("в состоянии loading показывает индикатор и не монтирует оболочку и children", () => {
    mockUseAuth.mockReturnValue({
      phase: "loading",
      enabled: false,
      error: null,
      login: vi.fn(),
      logout,
      retry,
    });

    render(
      <AuthGate Layout={TestLayout}>
        <div data-testid="protected-child">Контент</div>
      </AuthGate>,
    );

    expect(screen.getByTestId("auth-gate-loading")).toBeInTheDocument();
    expect(screen.queryByTestId("test-layout")).not.toBeInTheDocument();
    expect(screen.queryByTestId("protected-child")).not.toBeInTheDocument();
  });

  it("в состоянии error показывает Alert и кнопку «Повторить»", async () => {
    const user = userEvent.setup();
    mockUseAuth.mockReturnValue({
      phase: "error",
      enabled: true,
      error: "Ошибка сети",
      login: vi.fn(),
      logout,
      retry,
    });

    render(
      <AuthGate Layout={TestLayout}>
        <div data-testid="protected-child">Контент</div>
      </AuthGate>,
    );

    expect(screen.getByRole("alert")).toHaveTextContent("Ошибка сети");
    expect(screen.queryByTestId("protected-child")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Повторить" }));
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it("в состоянии unauthenticated на / редиректит на /login и не рендерит children", async () => {
    mockUsePathname.mockReturnValue("/");
    mockUseAuth.mockReturnValue({
      phase: "unauthenticated",
      enabled: true,
      error: null,
      login: vi.fn(),
      logout,
      retry,
    });

    render(
      <AuthGate Layout={TestLayout}>
        <div data-testid="protected-child">Контент</div>
      </AuthGate>,
    );

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith("/login");
    });
    expect(screen.queryByTestId("test-layout")).not.toBeInTheDocument();
    expect(screen.queryByTestId("protected-child")).not.toBeInTheDocument();
  });

  it("в состоянии unauthenticated на /login рендерит children без Layout", () => {
    mockUsePathname.mockReturnValue("/login");
    mockUseAuth.mockReturnValue({
      phase: "unauthenticated",
      enabled: true,
      error: null,
      login: vi.fn(),
      logout,
      retry,
    });

    render(
      <AuthGate Layout={TestLayout}>
        <div data-testid="login-child">Форма</div>
      </AuthGate>,
    );

    expect(screen.getByTestId("login-child")).toBeInTheDocument();
    expect(screen.queryByTestId("test-layout")).not.toBeInTheDocument();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("в состоянии authenticated на /login редиректит на /", async () => {
    mockUsePathname.mockReturnValue("/login");
    mockUseAuth.mockReturnValue({
      phase: "authenticated",
      enabled: true,
      error: null,
      login: vi.fn(),
      logout,
      retry,
    });

    render(
      <AuthGate Layout={TestLayout}>
        <div data-testid="login-child">Форма</div>
      </AuthGate>,
    );

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith("/");
    });
    expect(screen.queryByTestId("login-child")).not.toBeInTheDocument();
  });

  it("при authenticated и enabled=false рендерит Layout с children и без кнопки выхода в actions", () => {
    mockUseAuth.mockReturnValue({
      phase: "authenticated",
      enabled: false,
      error: null,
      login: vi.fn(),
      logout,
      retry,
    });

    render(
      <AuthGate Layout={TestLayout}>
        <div data-testid="protected-child">Контент</div>
      </AuthGate>,
    );

    expect(screen.getByTestId("test-layout")).toBeInTheDocument();
    expect(screen.getByTestId("test-layout-children")).toContainElement(
      screen.getByTestId("protected-child"),
    );
    expect(screen.getByTestId("test-layout-actions")).toBeEmptyDOMElement();
    expect(
      screen.queryByRole("button", { name: "Выйти" }),
    ).not.toBeInTheDocument();
  });

  it("при authenticated и enabled=true передаёт кнопку «Выйти» в actions, рендерит children и вызывает logout", async () => {
    const user = userEvent.setup();
    mockUseAuth.mockReturnValue({
      phase: "authenticated",
      enabled: true,
      error: null,
      login: vi.fn(),
      logout,
      retry,
    });

    render(
      <AuthGate Layout={TestLayout}>
        <div data-testid="protected-child">Контент</div>
      </AuthGate>,
    );

    expect(screen.getByTestId("test-layout")).toBeInTheDocument();
    expect(screen.getByTestId("test-layout-children")).toContainElement(
      screen.getByTestId("protected-child"),
    );
    const logoutBtn = screen.getByRole("button", { name: "Выйти" });
    expect(screen.getByTestId("test-layout-actions")).toContainElement(
      logoutBtn,
    );

    await user.click(logoutBtn);
    expect(logout).toHaveBeenCalledTimes(1);
  });
});
