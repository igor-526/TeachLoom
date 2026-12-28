"use client";

import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { getMcpBaseUrl } from "@/lib/config";
import type { IntegrationTokenStatusDto } from "@/types/api/integrationToken";
import {
  fetchIntegrationToken,
  issueIntegrationToken,
  revokeIntegrationToken,
} from "../services/integrationToken";

export function useIntegrationToken() {
  const [status, setStatus] = useState<IntegrationTokenStatusDto | null>(null);
  const [baseUrl, setBaseUrl] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const request = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      try {
        const url = getMcpBaseUrl();
        const current = await fetchIntegrationToken(controller.signal);
        if (controller.signal.aborted) return;
        setBaseUrl(url);
        setStatus(current);
      } catch {
        if (!controller.signal.aborted) setError("Не удалось загрузить состояние подключения MCP.");
      }
    }

    function hidePage() {
      request.current?.abort();
      // Браузер может сохранить DOM в bfcache после pagehide.
      flushSync(() => setToken(null));
    }

    function restorePage(event: PageTransitionEvent) {
      if (!event.persisted) return;
      setStatus(null);
      setSaving(false);
      setError(null);
      setAttempt((value) => value + 1);
    }

    void load();
    window.addEventListener("pagehide", hidePage);
    window.addEventListener("pageshow", restorePage);
    return () => {
      controller.abort();
      request.current?.abort();
      window.removeEventListener("pagehide", hidePage);
      window.removeEventListener("pageshow", restorePage);
    };
  }, [attempt]);

  function retry() {
    setError(null);
    setStatus(null);
    setAttempt((value) => value + 1);
  }

  async function change(action: "issue" | "revoke") {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setToken(null);
    setError(null);
    setSaving(true);
    try {
      if (action === "revoke") {
        await revokeIntegrationToken(controller.signal);
        if (!controller.signal.aborted) setStatus({ configured: false, issued_at: null });
      } else {
        const issued = await issueIntegrationToken(controller.signal);
        if (!controller.signal.aborted) {
          setStatus({ configured: true, issued_at: issued.issued_at });
          setToken(issued.token);
        }
      }
    } catch {
      if (controller.signal.aborted) return;
      // Ответ мог потеряться после записи: заново читаем серверное состояние.
      setStatus(null);
      setAttempt((value) => value + 1);
      setError("Не удалось подтвердить изменение токена MCP. Проверьте состояние подключения.");
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setSaving(false);
    }
  }

  return { status, baseUrl, token, error, saving, change, retry, hide: () => setToken(null) };
}
