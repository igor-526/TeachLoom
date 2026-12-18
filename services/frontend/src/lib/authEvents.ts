let unauthorizedHandler: (() => void) | null = null;

export function setUnauthorizedHandler(next: (() => void) | null): void {
  unauthorizedHandler = next;
}

export function getUnauthorizedHandler(): (() => void) | null {
  return unauthorizedHandler;
}

export function notifyUnauthorized(): void {
  unauthorizedHandler?.();
}
