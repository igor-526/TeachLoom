export type ApiErrorKind = "error" | "warning";

export type ApiNotifier = {
  error: (detail: string) => void;
  warning: (detail: string) => void;
};
