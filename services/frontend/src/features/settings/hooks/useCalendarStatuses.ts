"use client";

import { useEffect, useState } from "react";
import { ZodError } from "zod";
import { ApiClientError } from "@/api";
import { notifyApiError } from "@/lib/notifications";
import type { CalendarStatusDto, CalendarStatusSettingsDto, SaveCalendarStatusDto } from "@/types/api/calendarStatuses";
import {
  fetchCalendarStatuses,
  moveStatusIds,
  removeCalendarStatus,
  reorderCalendarStatuses,
  saveCalendarStatus,
} from "../services/calendarStatuses";

function errorMessage(error: unknown) {
  if (error instanceof ApiClientError) return error.detail;
  const message = error instanceof ZodError
    ? "Некорректный формат настроек от сервера"
    : "Не удалось связаться с сервером. Попробуйте ещё раз.";
  notifyApiError(500, message);
  return message;
}

export function useCalendarStatuses() {
  const [settings, setSettings] = useState<CalendarStatusSettingsDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [editing, setEditing] = useState<CalendarStatusDto | null | undefined>(undefined);
  const [saving, setSaving] = useState(false);
  const [reordering, setReordering] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetchCalendarStatuses(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setSettings(data);
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) setError(errorMessage(err));
      });
    return () => controller.abort();
  }, [attempt]);

  async function submit(status: SaveCalendarStatusDto | null) {
    if (!settings || saving || reordering || (!status && !editing)) return;
    setSaving(true);
    try {
      const data = status
        ? await saveCalendarStatus(settings.id, status)
        : await removeCalendarStatus(settings.id, editing!.id);
      setSettings(data);
      setEditing(undefined);
    } catch (err) {
      errorMessage(err);
    } finally {
      setSaving(false);
    }
  }

  /** Переносит статус и сообщает, ушёл ли запрос: прежнее место и края списка запроса не отправляют. */
  async function move(from: number, to: number) {
    if (!settings || saving || reordering) return false;
    const ids = moveStatusIds(settings.statuses, from, to);
    if (!ids) return false;
    setReordering(true);
    try {
      setSettings(await reorderCalendarStatuses(settings.id, ids));
    } catch (err) {
      errorMessage(err);
      // Справочник мог измениться в другой вкладке: показываем актуальный порядок.
      setAttempt((value) => value + 1);
    } finally {
      setReordering(false);
    }
    return true;
  }

  function retry() {
    setError(null);
    setAttempt((value) => value + 1);
  }

  return { settings, error, retry, editing, setEditing, saving, submit, reordering, move };
}
