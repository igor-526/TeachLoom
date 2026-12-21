import {
  useMemo,
  useSyncExternalStore,
  type AnchorHTMLAttributes,
  type MouseEvent,
} from "react";
import { vi } from "vitest";

/** Подмена `next/navigation` и `next/link` для тестов экранов с `?folder=`. */
let currentUrl = new URL("http://localhost/");
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function setTestUrl(href: string): void {
  currentUrl = new URL(href, "http://localhost");
  for (const listener of listeners) {
    listener();
  }
}

export function getTestUrl(): string {
  return `${currentUrl.pathname}${currentUrl.search}`;
}

export const routerPush = vi.fn((href: string) => setTestUrl(href));

const router = {
  push: (href: string) => routerPush(href),
  replace: (href: string) => setTestUrl(href),
  back: vi.fn(),
  forward: vi.fn(),
  refresh: vi.fn(),
  prefetch: vi.fn(),
};

export const navigationModule = {
  useSearchParams: () => {
    const search = useSyncExternalStore(
      subscribe,
      () => currentUrl.search,
      () => currentUrl.search,
    );
    return useMemo(() => new URLSearchParams(search), [search]);
  },
  usePathname: () =>
    useSyncExternalStore(
      subscribe,
      () => currentUrl.pathname,
      () => currentUrl.pathname,
    ),
  useRouter: () => router,
};

type TestLinkProps = AnchorHTMLAttributes<HTMLAnchorElement> & {
  href: string;
};

export function TestLink({ href, onClick, children, ...rest }: TestLinkProps) {
  return (
    <a
      href={href}
      onClick={(event: MouseEvent<HTMLAnchorElement>) => {
        onClick?.(event);
        if (event.defaultPrevented) {
          return;
        }
        event.preventDefault();
        routerPush(href);
      }}
      {...rest}
    >
      {children}
    </a>
  );
}
