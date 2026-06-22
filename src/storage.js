// ─────────────────────────────────────────────────────────
//  Speicher-Schicht
//
//  storage.get(key, shared) / storage.set(key, value, shared)
//
//   shared = true   → GEMEINSAME Daten (Veranstaltungen, Aufgaben,
//                     Paukplan, Wiki, Mitglieder, Zugangscode).
//                     Liegen in der Supabase-Cloud, sobald in
//                     config.js URL + Key hinterlegt sind – dann
//                     sehen alle Aktiven dasselbe. Ohne Cloud:
//                     lokaler Fallback (nur auf diesem Gerät).
//
//   shared = false  → PRIVATE Daten ("Mein Bereich", Anmeldung).
//                     Bleiben IMMER nur lokal auf dem jeweiligen
//                     Gerät/Browser – kommen nie in die Cloud.
// ─────────────────────────────────────────────────────────
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./config";

// Cloud nur aktiv, wenn echte Werte eingetragen wurden
const cloudEnabled =
  !!SUPABASE_URL &&
  !!SUPABASE_ANON_KEY &&
  !SUPABASE_URL.includes("DEIN") &&
  !SUPABASE_ANON_KEY.includes("DEIN");

let supabase = null;
if (cloudEnabled) {
  supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
}

export const isCloudEnabled = cloudEnabled;

// ── lokale Helfer ───────────────────────────────────────
function lsGet(k) {
  try {
    const v = localStorage.getItem(k);
    return v === null ? null : { value: v };
  } catch {
    return null;
  }
}
function lsSet(k, value) {
  try {
    localStorage.setItem(k, value);
    return { value };
  } catch {
    return null;
  }
}

export const storage = {
  async get(key, shared = false) {
    if (shared) {
      if (cloudEnabled) {
        const { data, error } = await supabase
          .from("kv_store")
          .select("value")
          .eq("key", key)
          .maybeSingle();
        if (error || !data) return null;
        return { value: data.value };
      }
      // gemeinsam, aber keine Cloud eingerichtet → lokaler Fallback
      return lsGet(key);
    }
    // privat → immer nur lokal, eigener Namensraum
    return lsGet("priv:" + key);
  },

  async set(key, value, shared = false) {
    if (shared) {
      if (cloudEnabled) {
        const { error } = await supabase
          .from("kv_store")
          .upsert({ key, value, updated_at: new Date().toISOString() });
        return error ? null : { value };
      }
      return lsSet(key, value);
    }
    return lsSet("priv:" + key, value);
  },
};

// Realtime (optional): ruft callback auf, sobald jemand etwas ändert.
// Der Planer aktualisiert ohnehin alle 25 s automatisch; diese Funktion
// steht für künftige Erweiterungen bereit.
export function subscribeToChanges(callback) {
  if (!cloudEnabled) return () => {};
  const channel = supabase
    .channel("kv-changes")
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "kv_store" },
      callback
    )
    .subscribe();
  return () => supabase.removeChannel(channel);
}
