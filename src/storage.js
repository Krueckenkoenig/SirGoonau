// ─────────────────────────────────────────────────────────
//  Speicher-Schicht + echte Anmeldung (Supabase Auth)
//
//  storage.get(key, shared) / storage.set(key, value, shared)
//   shared = true   → GEMEINSAME Daten (in der Supabase-Cloud, sobald
//                     in config.js URL + Key hinterlegt sind). Lesen/
//                     Schreiben ist per Datenbank-Regel nur für
//                     angemeldete Mitglieder erlaubt.
//   shared = false  → PRIVATE Daten ("Mein Bereich"): immer nur lokal
//                     auf dem jeweiligen Gerät.
//
//  auth.*  → Anmeldung mit E-Mail + Passwort über Supabase.
//            Konten legt der Admin im Supabase-Dashboard an
//            (Authentication → Users). Selbstregistrierung ist aus.
// ─────────────────────────────────────────────────────────
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./config";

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
  try { const v = localStorage.getItem(k); return v === null ? null : { value: v }; }
  catch { return null; }
}
function lsSet(k, value) {
  try { localStorage.setItem(k, value); return { value }; }
  catch { return null; }
}

export const storage = {
  async get(key, shared = false) {
    if (shared) {
      if (cloudEnabled) {
        const { data, error } = await supabase
          .from("kv_store").select("value").eq("key", key).maybeSingle();
        if (error || !data) return null;
        return { value: data.value };
      }
      return lsGet(key); // gemeinsam, aber keine Cloud → lokaler Fallback
    }
    return lsGet("priv:" + key); // privat → immer lokal
  },
  async set(key, value, shared = false) {
    if (shared) {
      if (cloudEnabled) {
        const { error } = await supabase
          .from("kv_store").upsert({ key, value, updated_at: new Date().toISOString() });
        return error ? null : { value };
      }
      return lsSet(key, value);
    }
    return lsSet("priv:" + key, value);
  },
};

// ── Anmeldung (Supabase Auth) ───────────────────────────
export const auth = {
  // true = echte Anmeldung verfügbar (Cloud eingerichtet)
  enabled: cloudEnabled,

  async getUser() {
    if (!cloudEnabled) return null;
    try { const { data } = await supabase.auth.getUser(); return data?.user || null; }
    catch { return null; }
  },

  async signIn(email, password) {
    if (!cloudEnabled) return { error: "Keine Cloud konfiguriert." };
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    return { user: data?.user || null, error: error ? error.message : null };
  },

  async signOut() {
    if (!cloudEnabled) return;
    try { await supabase.auth.signOut(); } catch {}
  },

  async resetPassword(email) {
    if (!cloudEnabled) return { error: "Keine Cloud konfiguriert." };
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: typeof window !== "undefined" ? window.location.origin : undefined,
    });
    return { error: error ? error.message : null };
  },

  async updatePassword(password) {
    if (!cloudEnabled) return { error: "Keine Cloud konfiguriert." };
    const { error } = await supabase.auth.updateUser({ password });
    return { error: error ? error.message : null };
  },

  async updateName(displayName) {
    if (!cloudEnabled) return { error: "Keine Cloud konfiguriert." };
    const { error } = await supabase.auth.updateUser({ data: { display_name: displayName } });
    return { error: error ? error.message : null };
  },

  // ruft callback(user|null) bei jeder Anmelde-Änderung auf
  onChange(callback) {
    if (!cloudEnabled) return () => {};
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      callback(session?.user || null);
    });
    return () => { try { data?.subscription?.unsubscribe?.(); } catch {} };
  },
};

