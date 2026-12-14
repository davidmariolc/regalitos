"use client";

import { createClient } from "@supabase/supabase-js";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

export interface RealtimeSettings {
  key: string;
  url: string;
}

export function useReservationUpdates({
  enabled,
  token,
  realtime,
  nextExpiry,
}: {
  enabled: boolean;
  token: string | null;
  realtime: RealtimeSettings | null;
  nextExpiry?: string | null;
}) {
  const router = useRouter();
  const key = realtime?.key;
  const url = realtime?.url;

  useEffect(() => {
    if (!enabled) {
      return;
    }
    let refreshTimer: number | undefined;
    function refresh() {
      if (document.visibilityState === "visible") {
        window.clearTimeout(refreshTimer);
        refreshTimer = window.setTimeout(() => router.refresh(), 120);
      }
    }
    const interval = window.setInterval(refresh, 30_000);
    document.addEventListener("visibilitychange", refresh);

    const client =
      token && url && key
        ? createClient(url, key, {
            auth: {
              persistSession: false,
              autoRefreshToken: false,
              detectSessionInUrl: false,
            },
          })
        : null;
    const channel = client
      ?.channel(`reservations:${token}`, { config: { private: true } })
      .on("broadcast", { event: "changed" }, refresh)
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          refresh();
        }
      });

    return () => {
      document.removeEventListener("visibilitychange", refresh);
      window.clearInterval(interval);
      window.clearTimeout(refreshTimer);
      if (channel) {
        client?.removeChannel(channel).catch(() => undefined);
      }
    };
  }, [enabled, key, router, token, url]);

  useEffect(() => {
    if (!(enabled && nextExpiry)) {
      return;
    }
    const delay = Math.max(0, Date.parse(nextExpiry) - Date.now());
    const timer = window.setTimeout(() => router.refresh(), delay + 250);
    return () => window.clearTimeout(timer);
  }, [enabled, nextExpiry, router]);
}
