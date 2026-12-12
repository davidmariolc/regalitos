import { useCallback, useEffect, useState } from "react";
import { saveList } from "../actions";
import type { GiftList, ListDetails } from "../domain/list";
import { detailsSchema } from "../domain/list";

// Conserva solo los cambios pendientes de esta pestaña durante una recarga.
function storePending(key: string, details?: ListDetails) {
  try {
    if (details) {
      sessionStorage.setItem(key, JSON.stringify(details));
    } else {
      sessionStorage.removeItem(key);
    }
  } catch {
    // El guardado en Supabase sigue disponible sin almacenamiento local.
  }
}

export function useAutosave(list: GiftList) {
  const key = `list:${list.creator_id}:${list.id}`;
  const [details, setDetails] = useState(() => detailsSchema.parse(list));
  const [state, setState] = useState<"saving" | "saved" | "failed">("saved");

  useEffect(() => {
    try {
      const pending = sessionStorage.getItem(key);
      if (pending) {
        const restored = detailsSchema.parse(JSON.parse(pending));
        if (list.mode_locked) {
          restored.mode = list.mode;
        }
        setDetails(restored);
        setState("saving");
      }
    } catch {
      storePending(key);
    }
  }, [key, list.mode, list.mode_locked]);

  useEffect(() => {
    if (state !== "saving") {
      return;
    }
    let current = true;
    const timer = setTimeout(async () => {
      const success = await saveList(list.id, details).catch(() => false);
      if (current) {
        if (success) {
          storePending(key);
        }
        setState(success ? "saved" : "failed");
      }
    }, 350);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [details, state, key, list.id]);

  const edit = useCallback(
    (change: Partial<ListDetails>) => {
      const next = { ...details, ...change };
      storePending(key, next);
      setDetails(next);
      setState("saving");
    },
    [details, key]
  );
  return { details, edit, state };
}
