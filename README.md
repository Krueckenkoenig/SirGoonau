# Corps Alemannia-Thuringia · Seniorats-Workspace

Digitaler Arbeitsplatz für das Seniorat des Corps Alemannia-Thuringia
Hannover zu Magdeburg. Läuft als Web-App (PC **und** Handy) und kann
über Vercel/Netlify kostenlos online gestellt werden.

## Funktionen

- **Anmeldung** mit Name/Couleurname und optionalem Zugangscode des Corps
- **Übersicht (Dashboard)** mit Kennzahlen und anstehenden Terminen
- **Terminkalender** – Monatsansicht aller Veranstaltungen
- **Veranstaltungen** in drei Phasen: Grundidee → Planung (Einkauf, Aktive,
  Ablauf, Gäste, Einladung) → Auswertung
- **Fuchs-Aufgaben** als Kanban-Board (Offen / In Bearbeitung / Erledigt)
- **Paukplan** – Wochenraster, Pflicht 4×/Woche (iaCB 1×), Wochen- und Semestersummen
- **Chargen-Wiki** mit fertigen Leitfäden (Senior, Consenior, Subsenior,
  Fuchsmajor, Kneipe, Mensur, Corpsprinzipien, Geschichte, Vorlage) – erweiterbar
- **Aktivitas** – Mitgliederverwaltung, Zugangscode, Datensicherung (Backup/Import)
- **Mein Bereich** – private Notizen, To-dos und Links (nur auf dem eigenen Gerät)

## Lokal starten (zum Ausprobieren)

Voraussetzung: Node.js (https://nodejs.org).

    npm install
    npm run dev

Dann die angezeigte Adresse (z. B. http://localhost:5173) im Browser öffnen.

## Online stellen (Vercel)

    npm install -g vercel
    vercel            # erstes Mal: einrichten
    vercel --prod     # für jede neue veröffentlichte Version

Alternativ über GitHub: Repository anlegen, Projekt pushen und in Vercel
mit dem Repository verbinden – dann veröffentlicht jeder `git push`
automatisch die neue Version.

## Gemeinsame Daten (Supabase-Cloud)

Ohne weitere Einrichtung speichert der Planer **lokal** auf dem jeweiligen
Gerät. Für eine gemeinsame Datenbasis aller Aktiven:

1. Auf https://supabase.com kostenlos ein Projekt anlegen (Region z. B. Frankfurt).
2. Den Inhalt von `supabase-setup.sql` einmalig im **SQL Editor** ausführen
   (legt die Tabelle `kv_store` an).
3. Unter **Settings → API** die **Project URL** und den **anon public key**
   kopieren und in `src/config.js` eintragen.
4. Neu veröffentlichen (`vercel --prod` bzw. `git push`).

Danach erscheint unten in der Seitenleiste „Gemeinsame Cloud · alle Aktiven",
und alle teilen sich Veranstaltungen, Aufgaben, Paukplan, Wiki und Mitglieder.

### Was liegt wo?
- **Gemeinsam (Cloud):** Veranstaltungen, Fuchs-Aufgaben, Paukplan, Chargen-Wiki,
  Mitglieder, Zugangscode.
- **Privat (nur lokal):** „Mein Bereich" (Notizen/To-dos/Links) und die Anmeldung.
  Diese Daten verlassen das Gerät nie.

## Ehrliche Hinweise zur Sicherheit

- Der **Zugangscode** ist ein einfacher Sichtschutz vor zufälligen Besuchern,
  keine verschlüsselte Anmeldung. Nur im Corps teilen.
- Die Datenbank-Regeln (RLS) sind bewusst offen: Wer URL **und** anon-Key kennt,
  kann Daten lesen und schreiben. Für ein internes Werkzeug genügt das; den
  Link nicht öffentlich streuen.
- Bei gleichzeitigem Bearbeiten desselben Eintrags gewinnt die zuletzt
  gespeicherte Fassung. Der Planer gleicht alle 25 Sekunden ab.
- Ladet in der **Aktivitas** regelmäßig ein **Backup** herunter.

## Projektstruktur

    index.html            Einstiegsseite
    src/main.jsx          React-Start
    src/App.jsx           die gesamte Anwendung
    src/storage.js        Speicher-Schicht (Cloud für gemeinsam, lokal für privat)
    src/config.js         Supabase-Zugangsdaten (hier eintragen)
    supabase-setup.sql    einmaliges Datenbank-Setup
    vite.config.js        Build-Konfiguration
