-- ═══════════════════════════════════════════════════════════
--  Einmaliges Setup für die Cloud-Datenbank (Supabase)
--
--  So gehst du vor:
--  1. In deinem Supabase-Projekt links auf  "SQL Editor"  klicken.
--  2. Den gesamten Inhalt dieser Datei hineinkopieren.
--  3. Auf  "Run"  klicken. Fertig.
-- ═══════════════════════════════════════════════════════════

-- Eine einfache Schlüssel-Wert-Tabelle. Der Planer legt darin
-- vier Einträge ab: Veranstaltungen, Aufgaben, Notizen, Wiki.
create table if not exists public.kv_store (
  key        text primary key,
  value      text,
  updated_at timestamptz default now()
);

-- Zugriffsschutz aktivieren
alter table public.kv_store enable row level security;

-- Regeln: Lesen, Anlegen und Ändern mit dem öffentlichen anon-Key erlauben.
-- (Für ein internes Corps-Werkzeug ausreichend. Siehe Hinweis in der README.)
drop policy if exists "kv_read"   on public.kv_store;
drop policy if exists "kv_insert" on public.kv_store;
drop policy if exists "kv_update" on public.kv_store;

create policy "kv_read"   on public.kv_store for select using (true);
create policy "kv_insert" on public.kv_store for insert with check (true);
create policy "kv_update" on public.kv_store for update using (true) with check (true);

-- Realtime einschalten, damit alle Nutzer Änderungen mitbekommen
alter publication supabase_realtime add table public.kv_store;
