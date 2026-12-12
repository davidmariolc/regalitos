import { useCallback, useEffect, useState } from "react";
import { saveList } from "../actions";
import type { GiftList, ListDetails } from "../domain/list";
import { changesSchema, detailsSchema } from "../domain/list";

type Changes = Partial<ListDetails>;

// Conserva solo las ediciones pendientes de esta pestaña durante una recarga.
function storePending(key: string, changes?: Changes) {
  try {
    if (changes) {
      sessionStorage.setItem(key, JSON.stringify(changes));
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
  const [pending, setPending] = useState<Changes>({});
  const [state, setState] = useState<"saving" | "saved" | "failed">("saved");

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(key);
      if (raw) {
        const restored = changesSchema.parse(JSON.parse(raw));
        if (list.mode_locked) {
          restored.mode = list.mode;
        }
        setDetails((previous) => ({ ...previous, ...restored }));
        setPending(restored);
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
      const success = await saveList(list.id, pending).catch(() => false);
      if (current) {
        if (success) {
          storePending(key);
          setPending({});
          setState("saved");
        } else {
          setState("failed");
        }
      }
    }, 350);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [pending, state, key, list.id]);

  const edit = useCallback(
    (change: Changes) => {
      const next = { ...pending, ...change };
      storePending(key, next);
      setDetails((previous) => ({ ...previous, ...change }));
      setPending(next);
      setState("saving");
    },
    [pending, key]
  );
  return { details, edit, state };
}
