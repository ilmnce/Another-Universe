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

/** Poll status persona tiap 30 detik supaya online/offline terasa hidup. */
export function usePresence(sessionId?: string | null, personaSlug = "laura") {
  const [presence, setPresence] = useState<PresenceState | null>(null);

  const refresh = useCallback(async () => {
    try {
      const query = new URLSearchParams({ persona: personaSlug });
      if (sessionId) query.set("sessionId", sessionId);
      const url = `/api/presence?${query.toString()}`;
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) return null;
      const data = (await res.json()) as PresenceState;
      setPresence(data);
      return data;
    } catch {
      return null;
    }
  }, [sessionId, personaSlug]);

  useEffect(() => {
    void refresh();
    // Tab tersembunyi tidak perlu polling, status dimuat ulang
    // begitu tab terlihat lagi lewat listener di bawah.
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, 30_000);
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
