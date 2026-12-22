"use client";

import { useCallback, useEffect, useState } from "react";
import { isAbortError, resolveScheduleErrorMessage } from "../services/calendarWorkspaces";
import {
  fetchScheduleParticipants,
  type ScheduleParticipants,
} from "../services/participants";

type ParticipantsState = {
  key: number;
  participants: ScheduleParticipants;
  error: string | null;
};

const EMPTY_PARTICIPANTS: ScheduleParticipants = { students: [], groups: [] };

export type UseScheduleParticipantsResult = {
  participants: ScheduleParticipants;
  loading: boolean;
  error: string | null;
  reload: () => void;
};

/** Активные ученики и группы для подписей занятий и окна создания. */
export function useScheduleParticipants(): UseScheduleParticipantsResult {
  const [reloadToken, setReloadToken] = useState(0);
  const [state, setState] = useState<ParticipantsState>({
    key: -1,
    participants: EMPTY_PARTICIPANTS,
    error: null,
  });

  useEffect(() => {
    const controller = new AbortController();

    fetchScheduleParticipants(controller.signal)
      .then((participants) => {
        if (controller.signal.aborted) {
          return;
        }
        setState({ key: reloadToken, participants, error: null });
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || isAbortError(err)) {
          return;
        }
        setState({
          key: reloadToken,
          participants: EMPTY_PARTICIPANTS,
          error: resolveScheduleErrorMessage(err),
        });
      });

    return () => {
      controller.abort();
    };
  }, [reloadToken]);

  const reload = useCallback(() => {
    setReloadToken((prev) => prev + 1);
  }, []);

  const loading = state.key !== reloadToken;

  return {
    participants: state.participants,
    loading,
    error: loading ? null : state.error,
    reload,
  };
}
