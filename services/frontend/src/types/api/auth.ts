export type AuthStatusDto = {
  enabled: boolean;
  authenticated: boolean;
};

export type AuthActionDto = {
  status: "ok";
};

export type TeacherLoginRequestDto = {
  password: string;
};

export type AuthPhase = "loading" | "error" | "unauthenticated" | "authenticated";

export type AuthContextValue = {
  phase: AuthPhase;
  enabled: boolean;
  error: string | null;
  login: (password: string) => Promise<void>;
  logout: () => Promise<void>;
  retry: () => void;
};
