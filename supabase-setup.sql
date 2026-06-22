-- ═══════════════════════════════════════════════════════════
--  Supabase-Setup für den Seniorats-Workspace
--  (mit echter Anmeldung – nur angemeldete Mitglieder haben Zugriff)
--
--  WICHTIGE REIHENFOLGE, damit du dich nicht selbst aussperrst:
--   1. Authentication → Users → "Add user": lege ZUERST DEIN
--      eigenes Konto an (E-Mail + Passwort).
--   2. ERST DANACH dieses SQL hier im SQL-Editor ausführen (Run).
--   3. Auf der Seite mit deinem Konto anmelden und die übrigen
--      Mitglieder ebenfalls unter Authentication → Users anlegen.
-- ═══════════════════════════════════════════════════════════

-- Schlüssel-Wert-Tabelle für die gemeinsamen Daten
create table if not exists public.kv_store (
  key        text primary key,
  value      text,
  updated_at timestamptz default now()
);

-- Zugriffsschutz aktivieren
alter table public.kv_store enable row level security;

-- Eventuell vorhandene ältere (offene) Regeln entfernen
drop policy if exists "kv_read"   on public.kv_store;
drop policy if exists "kv_insert" on public.kv_store;
drop policy if exists "kv_update" on public.kv_store;
drop policy if exists "kv_delete" on public.kv_store;

-- NEUE Regeln: NUR angemeldete Mitglieder dürfen lesen und schreiben.
-- Wer nicht angemeldet ist (nur mit dem öffentlichen anon-Key), bekommt nichts.
create policy "kv_read"   on public.kv_store for select to authenticated using (true);
create policy "kv_insert" on public.kv_store for insert to authenticated with check (true);
create policy "kv_update" on public.kv_store for update to authenticated using (true) with check (true);

-- Realtime einschalten (nur falls noch nicht geschehen) – optional
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'kv_store'
  ) then
    alter publication supabase_realtime add table public.kv_store;
  end if;
end $$;
