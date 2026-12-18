import type { ApiErrorKind, ApiNotifier } from "@/types/api/notifications";

let notifier: ApiNotifier | null = null;

export function setApiNotifier(next: ApiNotifier | null): void {
  notifier = next;
}

export function getApiNotifier(): ApiNotifier | null {
  return notifier;
}

export function notificationKindForStatus(status: number): ApiErrorKind {
  if (status === 404) {
    return "warning";
  }
  return "error";
}

export function notifyApiError(status: number, detail: string): void {
  const kind = notificationKindForStatus(status);
  if (kind === "warning") {
    notifier?.warning(detail);
  } else {
    notifier?.error(detail);
  }
}
