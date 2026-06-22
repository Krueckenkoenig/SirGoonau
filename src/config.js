// ─────────────────────────────────────────────────────────
//  Zugangsdaten für die Cloud (Supabase)
//
//  SOLANGE HIER NICHTS EINGETRAGEN IST, läuft der Planer ganz
//  normal mit lokaler Speicherung (nur auf diesem Gerät).
//
//  Für gemeinsame Nutzung im Seniorat:
//  1. Auf https://supabase.com kostenlos ein Projekt anlegen.
//  2. Dort unter  Settings → API  die beiden Werte kopieren:
//       - "Project URL"      → unten bei SUPABASE_URL einsetzen
//       - "anon public key"  → unten bei SUPABASE_ANON_KEY einsetzen
//  3. Das SQL aus  supabase-setup.sql  einmalig im Supabase
//     SQL-Editor ausführen (legt die Tabelle an).
//
//  Danach teilen sich alle dieselbe Datenbank.
// ─────────────────────────────────────────────────────────

export const SUPABASE_URL = "https://slstkitchwkddpslqtxr.supabase.co";
export const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNsc3RraXRjaHdrZGRwc2xxdHhyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODE4NTMzMDYsImV4cCI6MjA5NzQyOTMwNn0.ve-9zX9fCHGqJ4jbkpFrKlHs_HpowFkmyJb10FCLg8U";
