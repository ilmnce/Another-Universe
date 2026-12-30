"use client";

import { useCallback, useEffect, useState } from "react";
import type { Presence } from "@/lib/presence";

export interface WorldPresence {
  location: string | null;
  known: boolean;
  source: "story" | "chat" | null;
  expiresAt: string | null;
}

export type PresenceState = Presence & {
  pendingMessageId?: string | null;
  world?: WorldPresence;
};

/** Poll status Laura tiap 30 detik supaya online/offline terasa hidup. */
export function usePresence(sessionId?: string | null) {
  const [presence, setPresence] = useState<PresenceState | null>(null);

  const refresh = useCallback(async () => {
    try {
      const url = sessionId
        ? `/api/presence?sessionId=${encodeURIComponent(sessionId)}`
        : "/api/presence";
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) return null;
      const data = (await res.json()) as PresenceState;
      setPresence(data);
      return data;
    } catch {
      return null;
    }
  }, [sessionId]);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), 30_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refresh]);

  return { presence, setPresence, refreshPresence: refresh };
}
