"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback } from "react";

export const FOLDER_QUERY_PARAM = "folder";

export type UseCurrentFolderResult = {
  folderId: string | null;
  folderHref: (folderId: string | null) => string;
  openFolder: (folderId: string | null) => void;
};

/** Текущая папка из `?folder=<uuid>`; без параметра — корень. */
export function useCurrentFolder(): UseCurrentFolderResult {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname() || "/";
  const raw = searchParams.get(FOLDER_QUERY_PARAM);
  const folderId = raw ? raw : null;

  const folderHref = useCallback(
    (target: string | null) =>
      target
        ? `${pathname}?${FOLDER_QUERY_PARAM}=${encodeURIComponent(target)}`
        : pathname,
    [pathname],
  );

  const openFolder = useCallback(
    (target: string | null) => {
      router.push(folderHref(target));
    },
    [folderHref, router],
  );

  return { folderId, folderHref, openFolder };
}
