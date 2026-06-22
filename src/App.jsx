import { useState, useEffect, useRef, useCallback } from "react";
import { storage, isCloudEnabled, auth } from "./storage";

/* ════════════════════════════════════════════════════════════════
   CORPS ALEMANNIA-THURINGIA HANNOVER ZU MAGDEBURG
   Digitaler Seniorats-Workspace · grün–rot–gold
   Gemeinsame Cloud-Speicherung (shared storage) für die Aktivitas
   ════════════════════════════════════════════════════════════════ */

// ─── Design-Tokens (Corpsfarben) ─────────────────────────
const G   = "#1B3A28";   // Tiefes Corpsgrün (Flächen)
const GR  = "#1E7A3C";   // Couleur-Grün (Band)
const Au  = "#C8A44B";   // Gold
const P   = "#F5EFE0";   // Pergament (Hintergrund)
const R   = "#8B2635";   // Couleur-Rot / Burgund
const D   = "#1C1C1C";   // Schrift

// ─── Veranstaltungstypen & Prioritäten ───────────────────
const TYPES = {
  hochoffiziell: { label: "Hochoffiziell", bg: "#EDE9FE", color: "#6D28D9" },
  offiziell:     { label: "Offiziell",     bg: "#DBEAFE", color: "#1D4ED8" },
  inoffiziell:   { label: "Inoffiziell",   bg: "#D1FAE5", color: "#065F46" },
  corpsintern:   { label: "Corpsintern",   bg: "#FEF3C7", color: "#92400E" },
  extern:        { label: "Extern/Reise",  bg: "#FCE7F3", color: "#9D174D" },
};
const PRIO = {
  hoch:   { label: "Hoch",    bg: "#FEE2E2", color: "#991B1B", dot: "#EF4444" },
  mittel: { label: "Mittel",  bg: "#FEF3C7", color: "#92400E", dot: "#F59E0B" },
  niedrig:{ label: "Niedrig", bg: "#D1FAE5", color: "#065F46", dot: "#10B981" },
};
const TASKCOLS = [
  { id: "offen",          label: "Offen",          color: "#6B7280" },
  { id: "in_bearbeitung", label: "In Bearbeitung", color: "#D97706" },
  { id: "erledigt",       label: "Erledigt",       color: "#16A34A" },
];
const PHASEN = [
  { id: "p1", nr: "I",   label: "Grundidee",   sub: "Grobe Planung" },
  { id: "p2", nr: "II",  label: "Planung",     sub: "Explizite Ausarbeitung" },
  { id: "p3", nr: "III", label: "Auswertung",  sub: "Nachbereitung" },
];
const CHARGEN = ["Senior", "Consenior", "Subsenior", "Fuchsmajor", "Allgemein"];
const MITGLIED_STATUS = ["Senior", "Consenior", "Subsenior", "Fuchsmajor", "CB", "iaCB", "Fuchs"];
const PAUK_SOLL = 4; // Pflicht: 4× pro Woche (Regel)
const sollFor = (status) => status === "iaCB" ? 1 : 4; // iaCB nur 1×/Woche

let _n = Date.now();
const uid = () => (++_n).toString(36) + Math.floor(Math.random() * 1e4).toString(36);

// ─── Responsiv: erkennt schmale Bildschirme (Handy) ───────
const MOBILE_BP = 820;
function useIsMobile() {
  const [m, setM] = useState(typeof window !== "undefined" ? window.innerWidth <= MOBILE_BP : false);
  useEffect(() => {
    const on = () => setM(window.innerWidth <= MOBILE_BP);
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  return m;
}

// ─── Wochen-Hilfen (ISO-Kalenderwoche) ───────────────────
function mondayOf(d) {
  const x = new Date(d);
  const day = (x.getDay() + 6) % 7; // Mo=0
  x.setDate(x.getDate() - day);
  x.setHours(12, 0, 0, 0);
  return x;
}
function weekKey(d) {
  const t = new Date(d.valueOf());
  const dayN = (t.getDay() + 6) % 7;
  t.setDate(t.getDate() - dayN + 3);
  const firstThu = new Date(t.getFullYear(), 0, 4);
  const week = 1 + Math.round(((t - firstThu) / 864e5 - 3 + ((firstThu.getDay() + 6) % 7)) / 7);
  return `${t.getFullYear()}-KW${String(week).padStart(2, "0")}`;
}
const WD = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
const fmtDate = (s) => s ? new Date(s + "T12:00:00").toLocaleDateString("de-DE", { day: "2-digit", month: "long", year: "numeric" }) : "";

// ─── Wappen: echtes Wikipedia-Bild mit SVG-Fallback ───────
const WAPPEN_URL = "https://commons.wikimedia.org/wiki/Special:FilePath/Corps_Alemannia-Thuringia_zu_Magdeburg_Wappen.png?width=260";
function Wappen({ size = 40, hero = false }) {
  const [err, setErr] = useState(false);
  if (!err) {
    return (
      <img src={WAPPEN_URL} alt="Wappen Corps Alemannia-Thuringia" onError={() => setErr(true)}
        style={{ width: size, height: "auto", maxHeight: size * 1.3, objectFit: "contain", display: "block", flexShrink: 0 }} />
    );
  }
  // Fallback (SVG in Corpsfarben), falls das Bild nicht lädt
  return (
    <svg width={size} height={size * 1.18} viewBox="0 0 100 118" style={{ display: "block", flexShrink: 0 }}>
      <defs><clipPath id="shield"><path d="M8,6 H92 V64 Q92,98 50,114 Q8,98 8,64 Z" /></clipPath></defs>
      <g clipPath="url(#shield)">
        <rect x="0" y="0" width="100" height="40" fill={GR} />
        <rect x="0" y="40" width="100" height="38" fill={R} />
        <rect x="0" y="78" width="100" height="40" fill={Au} />
      </g>
      <path d="M8,6 H92 V64 Q92,98 50,114 Q8,98 8,64 Z" fill="none" stroke={Au} strokeWidth="3.5" />
      <text x="50" y="62" textAnchor="middle" fontFamily="'Playfair Display', Georgia, serif" fontSize="38" fontStyle="italic" fontWeight="600" fill="#fff" style={{ letterSpacing: "-2px" }}>A<tspan fill={Au} fontSize="26" dy="-2">·</tspan>T</text>
      <text x="50" y="98" textAnchor="middle" fontFamily="'Playfair Display', serif" fontSize="11" fontWeight="600" fill={G}>1865</text>
    </svg>
  );
}

// ─── Eingabe-Styles ───────────────────────────────────────
const iFull = { width: "100%", padding: "8px 12px", border: "1px solid #E5E7EB", borderRadius: 6, fontSize: 13, color: D, background: "white", outline: "none", boxSizing: "border-box", fontFamily: "inherit" };
const iSm   = { ...iFull, padding: "5px 9px", fontSize: 12, width: "auto" };
const iTA   = { ...iFull, resize: "vertical", minHeight: 90, lineHeight: 1.55 };
const lbl   = { display: "block", fontSize: 10, fontWeight: 600, color: G, textTransform: "uppercase", letterSpacing: "0.12em", marginBottom: 5 };
const card  = { background: "white", borderRadius: 10, border: "1px solid #E8E4D9", boxShadow: "0 1px 3px rgba(0,0,0,0.04)" };
const btnP  = { background: Au, color: G, border: "none", borderRadius: 6, padding: "8px 18px", fontSize: 13, fontWeight: 700, cursor: "pointer" };
const btnG  = { background: "none", border: "1px solid #E5E7EB", color: "#6B7280", borderRadius: 6, padding: "8px 14px", fontSize: 13, cursor: "pointer" };

function Box({ title, accent, right, children }) {
  return (
    <div style={{ ...card, padding: "18px 22px", marginBottom: 16 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14, paddingBottom: 9, borderBottom: "1px solid #F3F4F6" }}>
        <h3 style={{ fontFamily: "'Playfair Display', serif", fontSize: 15, color: accent || G, margin: 0 }}>{title}</h3>
        {right}
      </div>
      {children}
    </div>
  );
}
const Badge = ({ map, k }) => { const t = map[k] || Object.values(map)[0]; return <span style={{ background: t.bg, color: t.color, fontSize: 10, fontWeight: 700, padding: "2px 9px", borderRadius: 20, whiteSpace: "nowrap" }}>{t.label}</span>; };
const AddBtn = ({ onClick, label = "+ Hinzufügen" }) => <button onClick={onClick} style={{ marginTop: 8, background: "none", border: `1px dashed ${Au}`, color: "#8a7330", borderRadius: 6, padding: "6px 13px", fontSize: 11, fontWeight: 600, cursor: "pointer" }}>{label}</button>;
const DelBtn = ({ onClick }) => <button onClick={onClick} style={{ background: "none", border: "none", color: "#D1D5DB", cursor: "pointer", fontSize: 18, lineHeight: 1, flexShrink: 0, padding: "0 2px" }}>×</button>;
function Avatar({ name, size = 28 }) {
  const initials = name ? name.trim().split(" ").map(w => w[0]).slice(0, 2).join("").toUpperCase() : "?";
  const hue = name ? [...name].reduce((a, c) => a + c.charCodeAt(0), 0) % 360 : 0;
  return <div style={{ width: size, height: size, borderRadius: "50%", background: `hsl(${hue},38%,36%)`, color: "white", fontSize: size * 0.38, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>{initials}</div>;
}

// ─── Default-Inhalte ──────────────────────────────────────
const DEFAULT_WIKI = [
  { id: "seed-senior", charge: "Senior", semester: "Leitfaden", author: "", title: "Amt des Seniors – Aufgaben & Kneipenleitung", content: `AUFGABEN DES SENIORS (xxx)
Der Senior vertritt das Corps nach innen und außen und leitet es. Hinzu kommen organisatorische, diplomatische und repräsentative Aufgaben.

Hauptverantwortung:
— Leitung der meisten Convente (CC / AC / FCC)
— Leitung der Kneipen und Kommerse
— Direkter Ansprechpartner für den AHV und die Alten Herren allgemein
— Regelmäßige Teilnahme an den oSC-Sitzungen

KNEIPENLEITUNG
Eröffnung durch den Senior, z. B.: „Hiermit eröffne ich die …-Kneipe des WS/SS 20.. und trinke mit allen Anwesenden auf einen … Verlauf der Kneipe. Prost!"

Begrüßung der Gäste in fester Reihenfolge (jeweils mit einer Liedstrophe begleitet):
1. Seine Magnifizenz, der Rektor
2. Der Kanzler der Universität
3. Seine Spektabilität, der Dekan
4. Ehrengäste (Herr Titel Name)
5. Vertreter des Waffenrings
6. Vertreter aus HSC, dann WSC, dann KSCV
7. Vertreter einer verehrlichen Buxe
8. Vertreter anderer Verbindungen
9. Gäste
10. Eigene Corpsbrüder

— Senior-Rede: ca. 2–5 Minuten, freies Thema, am Ende Bezug zum Corps. Den AHV nicht vergessen und vor den Vertreterreden zu Wort kommen lassen.
— Ende des offiziellen Teils mit der Farbenstrophe, wahlweise mit Schoppensalamander.
— Inoffizium: lockerer, Reden möglich; Präsidiumswechsel beginnend beim Subsenior. Wechsel nicht auf jeder Kneipe durchführen.
— Ende der Kneipe: „Kneipe Ex, Bierdorf!" Im Bierdorf keine Regularien außer dem Verbot des Ex-Kneipens für Aktive.

(Quelle: Fuchsenbuch des Corps Alemannia-Thuringia, Kap. 7 u. 9.1)`, dokumente: [] },

  { id: "seed-consenior", charge: "Consenior", semester: "Leitfaden", author: "", title: "Amt des Conseniors – Fechtbetrieb & MC", content: `AUFGABEN DES CONSENIORS (xx)
Der Consenior ist für den Fechtbetrieb verantwortlich:
— Leitet und organisiert die Paukstunden
— Verantwortlich für Pflege des Pauk- und Mensurmaterials
— Gibt dem CC die Empfehlung, ob ein Paukant mensurreif ist
— Nimmt regelmäßig an den CSC-Sitzungen teil und handelt dort die Partien aus
— Trägt Verantwortung, dass am M-Tag alle Mensurutensilien vorhanden sind
— Leitet den Mensuren-Convent (MC)

MENSUREN-CONVENT (MC)
Der MC entscheidet, ob eine gefochtene Partie zieht (anerkannt wird). Leitung durch den Consenior; alle dreifarbigen Corpsbrüder haben Stimmrecht.
Gründe, dass eine Partie nicht zieht:
— Mucken (unnatürliche Bewegungen)
— Liegenbleiben
— incommentmäßiger / tiefer Hieb
— Verlassen der Mensur
— lautes Reden

ABLAUF DER MENSUR (Hannoveraner Schläger-Paukcomment, Kurzüberblick)
— 40 Gänge à 4 Hiebe; Kommandowechsel nach 20 Gängen; Anhieb hat die kommandogebende Partei.
— Entfernung = Länge eines Schlägers, von Brust zu Brust gemessen.
— Im HSC wird mit verhängter Auslage gefochten.
— Kommando: „Auf die Mensur, fertig, los!" Anhieb muss ein hoher Hieb sein (steiler als 45°).
— Erster und letzter Gang sind Ehrengänge (Klingen nur gekreuzt); in einer Reinigungspartie zieht auch der erste Gang scharf.
— Beteiligte: Paukanten, Sekundanten, Schlepper, Testanten, Unparteiischer, Schriftführer.

(Quelle: Fuchsenbuch, Kap. 8 u. 9.2)`, dokumente: [] },

  { id: "seed-subsenior", charge: "Subsenior", semester: "Stand 15.10.2025", author: "", title: "Handbuch Subsenior", content: `HANDBUCH SUBSENIOR (Stand: 15. Oktober 2025)

VORWORT
Der Subsenior ist grob für alles zuständig, was mit „Schriftkram" zu tun hat, und nimmt damit Senior und Consenior lästige Arbeit ab. Absprache mit beiden ist in vielen Fällen unerlässlich — der Subsenior ist „nur" die dritte Geige. Dieses Handbuch erhebt keinen Anspruch auf Vollständigkeit und ist fortlaufend zu ergänzen und aktuell zu halten.

PASSWÖRTER
— Werden separat übergeben (NICHT hier speichern!).
— Betroffene Systeme: E-Mail (Strato), Meldewesen, Microsoft 365, Google, Website, Spotify, Instagram.
— Regelmäßig ändern, insbesondere wenn Mitglieder ausscheiden; neue Passwörter umgehend den anderen Chargierten mitteilen.

SCHRIFTVERKEHR
— Auf Stil und Form achten (intern wie extern). Erste Briefe/Mails vor dem Absenden von einem erfahrenen Corpsbruder gegenlesen lassen.
— Grundsätzlich die „Vorlage Schriftverkehr" verwenden; Chargenbesetzung in der Fußzeile anpassen.
— Sinnvolle Anrede wählen (kein „Gruß zuvor"). Beispiele: an Corps „Sehr geehrte Herren", sonst „Sehr geehrter Herr X", „Hoher Vorort", „Lieber Corpsbruder X", „Liebe Corpsbrüder", „Lieber Alter Herr X". Nicht: „Lieber AH X" oder „Lieber X".
— Grußformeln: an Corpsbrüder „Mit corpsbrüderlichen Grüßen"; an Corps/Corpsstudenten „Mit corpsstudentischen Grüßen"; an andere Schlagende „Mit waffenstudentischen Grüßen"; an andere Verbindungen „Mit couleurstudentischen Grüßen". Unfreundlich ggf. „Mit corps-/waffenstudentischer Hochachtung".
— Meist schreibt man für den CC: zwischen Grußformel und Namen „Für den CC des Corps Alemannia-Thuringia".
— Namenszeichnung Geschmackssache: „Meier", „Meier x", „Meier Z! x", „CB Meier"; digitale Unterschrift möglich.
— An „Zivilisten" Anrede/Gruß sinnvoll anpassen („Freundliche Grüße", Vorname möglich).
— Stilvolle Standardsprache statt Alltagssprache. Anredepronomen (Sie, Ihr, Ihre, Du, Dein, Dich …) großschreiben.
— Per Brief gehen meist: Semesterprogramm + Begleitschreiben sowie Einladungen zu Stiftungsfest und Wurstessen. Alles andere per Mail. Ob der Subsenior das Schreiben verfasst, mit Senior/Consenior klären (Einladungen zu Veranstaltungen oft direkt vom Senior, zu Mensurtagen vom Consenior).

MAILVERKEHR
— Zugang über webmail.strato.com oder Outlook-App (Push-Benachrichtigungen empfehlenswert).
— Kein automatischer Spam-Ordner; viel Spam/Phishing. Zahlungsaufforderungen sind fast immer Phishing. Absende-Adresse prüfen, keine Links anklicken, keine Kreditkartendaten eingeben, im Zweifel Corpsbruder fragen, sonst löschen.
— Jede sinnvolle Mail prüfen: Vieles hat bis zum nächsten Convent Zeit (TOP Post), Dringendes per Screenshot an die zuständige Charge (Senior/Consenior) weiterleiten.
— WSC-Mails meist fristgebunden bestätigen. WSC-Rundschreiben an alle CB und iaCB weiterleiten (als Anhang eines CC-Protokolls oder in den Ferien als Extra-Mail).
— Vor jedem SC dem präsidierenden Corps des HSC den aktuellen Corpsbestand melden (Screenshot Meldewesen als PDF).
— Form/Stil wie bei Briefen. Mails von Externen, anderen Verbindungen und AH grundsätzlich beantworten (mind. kurze Bestätigung).

SEMESTERPROGRAMM
— Erstellung mit „Publisher". Versand an alle AH und ortsabwesenden Inaktiven; Ortsanwesende erhalten es persönlich.
— Außerdem an alle HSC-Corps, Viererbund, befreundete Corps, Prata-Schleusingen und Norbertina. Bei Unsicherheit erfahrene CB fragen.
— Für Anschreiben CAT-Datei + Seriendruck nutzen. Bestellmenge ca. 150 Stück pro Semester.
— Am Semesterende das kommende Sempro an den WSC senden (Frist im WSC-Rundschreiben beachten).

MICROSOFT 365 & CLOUD
— Corps zahlt 70 €/Jahr für Microsoft 365 → nutzen. Word lokal installieren (Protokolle/Einladungen), Excel/OneDrive per Web ausreichend.
— Der Subsenior verwaltet die Corpscloud: Ordner „Protokolle und Dokumente" im OneDrive. Jeder CB soll per Link Lese-, aber kein Bearbeitungsrecht haben.
Ordnerstruktur:
  01 — Protokolle (AC, CC+aoCC, FCC, AHC, oWSC, oSC, CsC), Einladungen, WSC-Rundschreiben; semesterweise archiviert (AC/CC genehmigt). Am Semesterende auf Vollständigkeit prüfen.
  02 — CAT-Datei (Datenkrake): wenige Wochen nach Semesterbeginn als Kopie an alle CB; jeder prüft seine Zeile. Änderungen (Füchse, Austritte, Statusänderungen) zügig pflegen.
  03–06 — Constitution, Geschäftsordnung, HSC-/WSC-Comment, Fechtcomments; aktualisierte Fassungen zügig einpflegen.
  07 — Digitalisierung des Paukbuchs (kann fortgeführt werden).
  08 — Vorlage Schriftverkehr.
  09 — ATIBs (gesendete zügig ablegen; leere Platzhalter für ausstehende anlegen).
  10 — Nützliche Formulare.
— Zusätzlich Ordner „Füchse": FM und Füchse mit Bearbeitungsrecht; auf Aufforderung des FM alten Link deaktivieren und neuen erstellen.

PROTOKOLLE
— Laut Constitution protokolliert der Subsenior AC, CC, FCC und AHC (AHC oft von AH — absprechen). Bei MC nur das Ergebnis ins Paukbuch.
— Vorgehen: Protokoll des letzten Convents nehmen, Stichpunkte ersetzen. Variante 1: live stichpunktartig mitschreiben, am Folgetag ausformulieren (ggf. Pause erbitten). Variante 2: mit Handy aufnehmen, am Folgetag schreiben, Aufnahme nach Abstimmung löschen.
— Fertiges Protokoll als PDF exportieren, mit Anhängen (z. B. via PDF24) zusammenführen und an den richtigen Verteiler senden (AC → AC-Verteiler, CC → CC-Verteiler).

GOOGLE-ACCOUNT
— Am PC anmelden (Handy eingeschränkt).
— Kalender: „CAT Aktive" (Schreibrecht für ac-cat) und „CAT Semesterprogramm" (Schreibrecht nur Subsenior; für AH-Termine; oSC/CsC eher in den Aktiven-Kalender).
— Mail-Verteiler (groups.google.com): ah-cat (AH), cc-cat (CB + iaCB), ac-cat (F + CB + iaCB), f-cat (F + FM, ohne CC-Mail). Die CC-Mail ist überall Mitglied außer f-cat. Bei Statusänderungen/Neuaufnahmen aktualisieren.
— Geburtstagserinnerer (Sheets): bei Philistrierungen/Toden aktualisieren, Layout beibehalten. Skript über Erweiterungen > Apps Script (mit Bedacht). Aktuell Erinnerung 3 Tage vorher an f-cat und CC-Mail. Wenn keine Füchse da sind, schreibt der Subsenior die Karten.

MELDEWESEN (WSC/KSCV)
— Wichtige Veränderungen dem WSC melden: Chargen (Vergabe/Entzug/Rücktritt), Acception, Reception, Inaktivierung, Reaktivierung, Philistrierung, Beurlaubung (und Ende), Tod, Austritt, Rausschmiss, Ortswechsel Inaktiver, gelinde/geschärfte Dimission, CC-Ferien/Ferienvertreter, Chargen des Folgesemesters.
— Bei Philistrierung wird eine veröffentlichte Wohnadresse benötigt. Wer das nicht will: Editharing 34 angeben und direkt danach Anschriftenänderung melden (wird nicht veröffentlicht). Umzüge von AH melden (Corpszeitschrift-Abo).
— Vor jedem oSC dem HSC melden (alle Infos unter „Meldungen löschen" als PDF-Screenshot an das präsidierende Corps, am besten als Antwort auf die oSC-Einladung).

GESCHÄFTSORDNUNG & CONSTITUTION
— Beschlossene Änderungen umsetzen, auf korrekte Formatierung achten (Constitution vorher gegenlesen lassen). Neue Fassung am besten mit dem FCC-/CC-Protokoll versenden.

WEBSITE / INSTAGRAM
— Website: jedes Semester Semesterprogramm und Chargenbesetzung aktualisieren.
— Instagram: bisher stiefmütterlich, ausbaufähig.

ATIBs
— Im Cloud-Ordner ablegen. Der Subsenior kontrolliert, dass alle ATIBs geschrieben werden, und erinnert die CB auf den Conventen. Findet sich niemand, schreibt er selbst. Am Semesterende an den ATIB-Redakteur übergeben.

CHECKLISTE (unvollständig)
Semesterbeginn: CAT-Datei an AH; neue Chargen im Meldewesen; Cloud-Archivierung des Vorgängers prüfen, neuen Semesterordner anlegen; ATIB-Vollständigkeit prüfen; Website (Sempro + Chargen); Sempro an Vorort.
Statusänderung: im Meldewesen melden; CAT-Datei und Googlegroups aktualisieren.
Semesterende: CAT-Datei kontrollieren; Chargenrücktritt melden; Protokolle in Cloud archivieren; ATIBs eintreiben und ablegen; Sempro an Vorort.

(Quelle: Handbuch Subsenior, Corps Alemannia-Thuringia, Stand 15.10.2025)`, dokumente: [] },

  { id: "seed-fuchsmajor", charge: "Fuchsmajor", semester: "Leitfaden", author: "", title: "Amt des Fuchsmajors", content: `AUFGABEN DES FUCHSMAJORS (FM)
— Unterrichtet die Füchse wöchentlich in den für einen Corpsstudenten wichtigen Themen.
— Wahrt die Rechte der Füchse gegenüber dem CC.
— Betreut und kontrolliert bei der Kneipe den Fuchsenstall (Contrarium).
— Wird meist von älteren Aktiven bzw. Inaktiven ausgeführt.

FÜCHSE AUF DER KNEIPE (Auszug)
— Füchse haben nicht das Recht zuzuprosten.
— Wird ein Fuchs angesprochen, bittet er beim FM um das Wort.
— Während des Silentiums herrscht Ruhe; die Kneipe darf nicht verlassen werden (sonst beim FM mit vollem Glas wieder einpauken).

(Quelle: Fuchsenbuch, Kap. 9.4 u. 7.5)`, dokumente: [] },

  { id: "seed-kneipe", charge: "Allgemein", semester: "Referenz", author: "", title: "Die Kneipe – Aufbau, Salamander & Vertreterrede", content: `DIE KNEIPE – AUFBAU & ABLAUF
Teile: Offizium (förmlich: Begrüßung, Reden), Inoffizium (lockerer, Spaßreden, freiere Lieder), Bierdorf (Ausklang; Chargen und FM dürfen die Plätze verlassen).
Beteiligte: Präsidium mit den drei Chargen, FM mit den Füchsen, Corona (alle Gäste).

SCHOPPENSALAMANDER
„Ad exercitium salamandri 1! 2! 3! 1!" (trinken) – „2! 3!" (Gläser absetzen) – langgezogen „1! 2! 3!" (Gläser gerieben) – kurz „1! 2! 3!" (bei 3 kräftig aufstoßen) – „Salamander ex!"

VERTRETERREDE (zu Gast auf anderen Häusern)
Einstieg: „Hohes Präsidium! Sehr verehrte Herren! Als Vertreter meines CC der Alemannia-Thuringia danke ich Ihnen für die Einladung, die freundlichen Worte der Begrüßung und den herzlichen Empfang am heutigen Abend, sowie den auf meinen CC und unser Wohl getrunkenen Schluck."
Mittelteil kurz (max. 1 Min.). Schluss: „… und trinke auf ein ewiges vivat, crescat, floreat Ihres wohllöblichen CC der … einen kräftigen Schluck, was mir der Zufall im Glase gelassen hat."

KLEINE VERHALTENSREGELN
— Während der Kneipe darf die Kneipe nicht verlassen werden; sonst beim FM mit vollem Glas wieder einpauken.
— Während des Silentiums herrscht Ruhe.
— Zuprosten: Mütze kurz heben, Glas nehmen, „Lieber … auf dein Wohl". Wird man angeprostet, kurz mit der Mütze grüßen und einige Minuten später mit „Ich erlaube mir nachzukommen" durch eigenes Zuprosten antworten — nicht sofort zurückprosten.
— Quergesänge nur im inoffiziellen Teil.

(Quelle: Fuchsenbuch, Kap. 7)`, dokumente: [] },

  { id: "seed-mensur", charge: "Allgemein", semester: "Referenz", author: "", title: "Mensur – Paukcomment, Schutz & Trefferflächen", content: `MENSUR – HANNOVERANER SCHLÄGER-PAUKCOMMENT
Beteiligte: Paukanten, Sekundanten, Schlepper, Testanten, Unparteiischer, Schriftführer.

ABLAUF
— 40 Gänge à 4 Hiebe; Kommandowechsel nach 20 Gängen. Entfernung = Schlägerlänge, von Brust zu Brust. Im HSC verhängte Auslage.
— Kommando „Auf die Mensur, fertig, los!"; Anhieb = hoher Hieb (steiler als 45°). Erster und letzter Gang = Ehrengang (Klingen gekreuzt); in Reinigungspartien zieht der erste Gang scharf.
— Ein Gang ohne Treffer auf die commentgemäße Fläche wird annulliert.

SCHUTZ DES PAUKANTEN
Mensurbrille mit Ohrenleder, Halsbandagen, Kettenhemd, Rückenschutz, Mensurstulp, Mensurhandschuh, Tiefschutz, weiße Hose, Mensurschläger.
SCHUTZ DES SEKUNDANTEN
Sekundantenweste, Sekundantenmaske, Halsbinde, Stulp mit Handschuh, Farbenschurz, Sekundantenschläger, weiße Hose.

SCHLÄGER (Korbschläger)
Klinge mindestens 82 cm; Schliff mindestens 20 cm, maximal 25 cm (Oberseite) bzw. 40 cm (Unterseite); Spitze rund und stumpf; maximal 3 mm zum Mittelgrat geschliffen (Mittelgrat selbst nicht); Hohlschliff verboten.

TREFFERFLÄCHEN
Prim (oben), Sekond (unten), steile/horizontale/tiefe Terz (links), steile/horizontale/tiefe Quart (rechts).

MC siehe Eintrag „Amt des Conseniors".

(Quelle: Fuchsenbuch, Kap. 8.3–8.8)`, dokumente: [] },

  { id: "seed-prinzipien", charge: "Allgemein", semester: "Referenz", author: "", title: "Corpsprinzipien", content: `CORPSPRINZIPIEN
— Studienprinzip: Der erfolgreiche Studienabschluss steht im Mittelpunkt; Corpsbrüder unterstützen sich gegenseitig.
— Toleranzprinzip: Offen für jeden Studenten unabhängig von Religion, Herkunft oder Nationalität; Abgrenzung zu politisch oder religiös gebundenen Verbindungen.
— Lebensbundprinzip: Mitgliedschaft über das Studium hinaus; alle Mitglieder sind gleichwertig, das „Du" ist Ausdruck der Verbundenheit.
— Conventsprinzip: Wichtige Entscheidungen werden demokratisch auf den Conventen beschlossen.
— Mensurprinzip: Das akademische Fechten als zentrales, charakter- und gemeinschaftsstärkendes Element.

(Quelle: Fuchsenbuch, Kap. 6)`, dokumente: [] },

  { id: "seed-geschichte", charge: "Allgemein", semester: "Referenz", author: "", title: "Geschichte der Alemannia-Thuringia", content: `GESCHICHTE DER ALEMANNIA-THURINGIA (Kurzüberblick)

ALEMANNIA HANNOVER
1865 Gründung als „Blase" in der Eilenriede (Farben schwarz-rot-gold) · 1870 Neugründung als Landsmannschaft Alemannia (Farben grün-rot-gold) · 1874 Aufnahme als Corps im SC zu Hannover (WSC) · 1877 Freundschaft mit Thuringia · 1933/35 Auflösung durch die NS-Diktatur · 1954 Restitution.

THURINGIA DRESDEN
1866 Gründung als Tochtercorps von Teutonia Dresden (Farben schwarz-blau-weiß) · 1875 Eintritt in den WSC · 1936 Auflösung · 1952 Restitution in Karlsruhe.

FUSION & MAGDEBURG
1956 Fusion zum Corps Alemannia-Thuringia (Sitz Hannover) · 1965 100-jähriges Stiftungsfest · 2002 Einstellung des Aktivbetriebs in Hannover · 2005 erste Antrittskneipe in Magdeburg · 2006 Restitution in Magdeburg, wieder Mitglied im WSC und beigeordnetes Corps im HSC · 2007 Einzug Editharing 34.

(Quelle: Fuchsenbuch, Kap. 4)`, dokumente: [] },

  { id: "seed-vorlage", charge: "Allgemein", semester: "Vorlage", author: "", title: "Vorlage – Erfahrungsbericht der Charge", content: `SEMESTER: [z. B. SS 2026]
CHARGE: [Name], [Amt]

WAS GUT LIEF:
—

WAS SCHWIERIG WAR:
—

EMPFEHLUNGEN FÜR DEN NACHFOLGER:
—

WICHTIGE KONTAKTE / TERMINE:
—`, dokumente: [] },
];

// Versionierung des Wiki-Seeds: bei Erhöhung werden die verwalteten
// Standard-Einträge neu eingespielt; selbst angelegte Einträge bleiben erhalten.
const WIKI_SEED_VERSION = 2;
const MANAGED_WIKI_IDS = ["w1", "w2", "w3", "w4", "seed-senior", "seed-consenior", "seed-subsenior", "seed-fuchsmajor", "seed-kneipe", "seed-mensur", "seed-prinzipien", "seed-geschichte", "seed-vorlage"];

// ─── Event-Template (3 Phasen) ────────────────────────────
const mkEvent = () => ({
  id: uid(),
  title: "Neue Veranstaltung",
  type: "offiziell",
  status: "idee", // idee | planung | abgeschlossen
  createdAt: new Date().toISOString(),
  // Phase I
  date: "", uhrzeit: "", ort: "Konstante (Editharing 34)",
  idee: "", zielgruppe: "", p1notes: "",
  // Phase II
  einkauf: [], aktive: [], ablauf: [], gaeste: [], einladung: "",
  // Phase III
  gutLief: "", schlechtLief: "", tipps: "", dokumente: [],
});
const mkTask = (eventId = "") => ({ id: uid(), titel: "", beschreibung: "", assignee: "", prio: "mittel", status: "offen", deadline: "", eventId, createdAt: new Date().toISOString() });

// ─── Storage (geteilt = Cloud für alle Aktiven) ───────────
const SKEY = { members: "catp-members", events: "catp-events", tasks: "catp-tasks", pauk: "catp-pauk", wiki: "catp-wiki", config: "catp-config" };
const STORAGE_TIMEOUT = 9000; // ms – großzügig für Cloud-Kaltstart, aber kein endloses Warten

// Führt einen Speicherzugriff mit Zeitlimit aus.
// Ergebnis: { ok:true, value } bei Erfolg – { ok:false } bei Fehler ODER Timeout.
// WICHTIG: Bei ok:false darf der Aufrufer vorhandene Daten NICHT durch Leeres
// ersetzen. Genau das verhindert, dass eine langsame Cloud Daten löscht.
function withTimeout(factory) {
  return new Promise((resolve) => {
    let done = false;
    const finish = (r) => { if (!done) { done = true; resolve(r); } };
    const timer = setTimeout(() => finish({ ok: false }), STORAGE_TIMEOUT);
    Promise.resolve().then(factory).then(
      (v) => { clearTimeout(timer); finish({ ok: true, value: v }); },
      () => { clearTimeout(timer); finish({ ok: false }); }
    );
  });
}
// LESEN – liefert { ok, data }. data nur gültig, wenn ok === true.
async function getShared(key, fb) {
  const r = await withTimeout(() => storage.get(key, true));
  if (!r.ok) return { ok: false };
  try { return { ok: true, data: r.value?.value ? JSON.parse(r.value.value) : fb }; } catch { return { ok: true, data: fb }; }
}
async function getPrivate(key, fb) {
  const r = await withTimeout(() => storage.get(key, false));
  if (!r.ok) return { ok: false };
  try { return { ok: true, data: r.value?.value ? JSON.parse(r.value.value) : fb }; } catch { return { ok: true, data: fb }; }
}
// SCHREIBEN (geteilt = Cloud, privat = lokal)
async function setShared(key, v)  { await withTimeout(() => storage.set(key, JSON.stringify(v), true)); }
async function setPrivate(key, v) { await withTimeout(() => storage.set(key, JSON.stringify(v), false)); }

/* ════════════════ HAUPT-APP ════════════════ */
export default function App() {
  const [view, setView]       = useState("dashboard");
  const [members, setMembers] = useState([]);
  const [events, setEvents]   = useState([]);
  const [tasks, setTasks]     = useState([]);
  const [pauk, setPauk]       = useState({});
  const [wiki, setWiki]       = useState(DEFAULT_WIKI);
  const [selId, setSelId]     = useState(null);
  const [phase, setPhase]     = useState("p1");
  const [ready, setReady]     = useState(false);
  const [lastSync, setLastSync] = useState(null);
  const [syncing, setSyncing] = useState(false);
  // Anmeldung & privater Bereich
  const [config, setConfig]   = useState({ accessCode: "" });
  const [me, setMe]           = useState(null);          // { name, email }
  const [authed, setAuthed]   = useState(false);
  const [authReady, setAuthReady] = useState(!auth.enabled); // bei echter Anmeldung erst Session prüfen
  const [priv, setPriv]       = useState({ notes: "", tasks: [] }); // privat pro Person
  const [savingEnabled, setSavingEnabled] = useState(false); // erst nach erfolgreichem Laden speichern
  const editingRef = useRef(false);
  const isMobile = useIsMobile();
  const [navOpen, setNavOpen] = useState(false);

  useEffect(() => {
    const l = document.createElement("link");
    l.rel = "stylesheet";
    l.href = "https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,500;0,600;1,600&family=Inter:wght@300;400;500;600;700&display=swap";
    document.head.appendChild(l);
    const s = document.createElement("style");
    s.textContent = `
      .catp-scrollx { overflow-x: auto; -webkit-overflow-scrolling: touch; }
      @media (max-width: ${MOBILE_BP}px) {
        .catp-pad { padding: 20px 16px !important; }
        .catp-grid-stats { grid-template-columns: repeat(2,1fr) !important; }
        .catp-grid-2col  { grid-template-columns: 1fr !important; }
        .catp-grid-3col  { grid-template-columns: 1fr !important; }
        .catp-modal      { max-width: 100% !important; }
        .catp-wrap       { flex-wrap: wrap !important; }
      }
    `;
    document.head.appendChild(s);
  }, []);

  const applyUser = useCallback((user) => {
    if (user) {
      const nm = user.user_metadata?.display_name || (user.email ? user.email.split("@")[0] : "Mitglied");
      setMe({ name: nm, email: user.email || "" });
      setAuthed(true);
    } else {
      setMe(null); setAuthed(false); setSavingEnabled(false);
    }
  }, []);

  // Echte Anmeldung (Supabase): vorhandene Session prüfen + auf Änderungen hören
  useEffect(() => {
    if (!auth.enabled) return;
    let unsub = () => {};
    (async () => {
      const user = await auth.getUser();
      applyUser(user);
      setAuthReady(true);
      unsub = auth.onChange((u) => applyUser(u));
    })();
    return () => unsub();
  }, [applyUser]);

  const reloadAll = useCallback(async () => {
    setSyncing(true);
    const [rm, re, rt, rp, rw, rc] = await Promise.all([
      getShared(SKEY.members, []),
      getShared(SKEY.events, []),
      getShared(SKEY.tasks, []),
      getShared(SKEY.pauk, {}),
      getShared(SKEY.wiki, DEFAULT_WIKI),
      getShared(SKEY.config, { accessCode: "" }),
    ]);
    // Nur erfolgreiche Lesevorgänge übernehmen – fehlgeschlagene NICHT überschreiben
    if (rm.ok) setMembers(rm.data);
    if (re.ok) setEvents(re.data);
    if (rt.ok) setTasks(rt.data);
    if (rp.ok) setPauk(rp.data);
    if (rw.ok) setWiki(rw.data && rw.data.length ? rw.data : DEFAULT_WIKI);
    if (rc.ok) setConfig(rc.data);
    const ok = rm.ok && re.ok && rt.ok && rp.ok && rw.ok && rc.ok;
    setLastSync(Date.now()); setSyncing(false);
    return { cfg: rc.ok ? rc.data : { accessCode: "" }, ok };
  }, []);

  useEffect(() => {
    if (auth.enabled && !authReady) return;                 // warten, bis Session geprüft ist
    if (auth.enabled && !authed) { setReady(true); return; } // nicht angemeldet → Login zeigen, nichts laden
    let cancelled = false;
    (async () => {
      let bootOk = false;
      try {
        const boot = await reloadAll();
        bootOk = boot.ok;
        const reads = [
          getPrivate("catp-priv", { notes: "", tasks: [] }),
          getShared(SKEY.wiki, null),
          getShared("catp-wikiseed", 0),
        ];
        if (!auth.enabled) reads.push(getPrivate("catp-me", null)); // Namens-Login merken (nur ohne echte Anmeldung)
        const [rPriv, rWiki, rSeed, rMe] = await Promise.all(reads);
        if (cancelled) return;
        if (rPriv.ok) setPriv(rPriv.data);
        if (!auth.enabled && rMe?.ok && rMe.data?.name) { setMe(rMe.data); setAuthed(true); }
        // Wiki-Seed/Upgrade NUR bei erfolgreichem Lesen (sonst nichts überschreiben)
        if (boot.ok && rWiki.ok && rSeed.ok) {
          const storedWiki = rWiki.data, seedV = rSeed.data;
          if (!storedWiki || !storedWiki.length || seedV < WIKI_SEED_VERSION) {
            const userArticles = (storedWiki || []).filter(a => !MANAGED_WIKI_IDS.includes(a.id));
            const merged = [...DEFAULT_WIKI, ...userArticles];
            setWiki(merged);
            setShared(SKEY.wiki, merged);
            setShared("catp-wikiseed", WIKI_SEED_VERSION);
          }
        }
      } catch {
        /* Speicher gerade nicht erreichbar – App trotzdem starten, aber NICHT speichern */
      } finally {
        if (!cancelled) {
          // Automatisches Speichern erst freigeben, wenn einmal sauber geladen wurde.
          if (bootOk) setSavingEnabled(true);
          setReady(true);
        }
      }
    })();
    return () => { cancelled = true; };
  }, [reloadAll, authReady, authed]);
  // sanfte Synchronisation alle 25 s – erst ab erfolgreichem Laden, pausiert beim Bearbeiten
  useEffect(() => {
    if (!savingEnabled) return;
    const id = setInterval(() => { if (!editingRef.current) reloadAll(); }, 25000);
    return () => clearInterval(id);
  }, [reloadAll, savingEnabled]);
  useEffect(() => { editingRef.current = view === "detail"; }, [view]);

  // Persistenz (geteilt) – nur wenn Speichern freigegeben ist
  useEffect(() => { if (savingEnabled) setShared(SKEY.members, members); }, [members, savingEnabled]);
  useEffect(() => { if (savingEnabled) setShared(SKEY.events, events); }, [events, savingEnabled]);
  useEffect(() => { if (savingEnabled) setShared(SKEY.tasks, tasks); }, [tasks, savingEnabled]);
  useEffect(() => { if (savingEnabled) setShared(SKEY.pauk, pauk); }, [pauk, savingEnabled]);
  useEffect(() => { if (savingEnabled) setShared(SKEY.wiki, wiki); }, [wiki, savingEnabled]);
  useEffect(() => { if (savingEnabled) setShared(SKEY.config, config); }, [config, savingEnabled]);
  // Privat (lokal) – funktioniert auch ohne Cloud
  useEffect(() => { if (ready && authed) setPrivate("catp-priv", priv); }, [priv, ready, authed]);

  const handleLogin = (m) => { setMe(m); setPrivate("catp-me", m); setAuthed(true); }; // nur Namens-Login (ohne echte Anmeldung)
  const handleLogout = async () => {
    if (auth.enabled) { await auth.signOut(); } else { setPrivate("catp-me", null); }
    setAuthed(false); setMe(null); setSavingEnabled(false); setView("dashboard");
  };

  const ev = events.find(e => e.id === selId);
  const openEv = (id) => { setSelId(id); setPhase("p1"); setView("detail"); };
  const newEv  = () => { const e = mkEvent(); setEvents(p => [e, ...p]); openEv(e.id); };
  const updEv  = (id, patch) => setEvents(p => p.map(e => e.id === id ? { ...e, ...patch } : e));
  const delEv  = (id) => { if (!window.confirm("Veranstaltung wirklich löschen?")) return; setEvents(p => p.filter(e => e.id !== id)); setView("events"); };

  const openTasks = tasks.filter(t => t.status !== "erledigt").length;
  const aktive = members.filter(m => m.aktiv !== false);

  const NAV = [
    ["dashboard", "◈",  "Übersicht"],
    ["kalender",  "🗓",  "Terminkalender"],
    ["events",    "📋", "Veranstaltungen"],
    ["fuchs",     "🦊", "Fuchs-Aufgaben"],
    ["pauk",      "⚔",  "Paukplan"],
    ["wiki",      "📖", "Chargen-Wiki"],
    ["aktivitas", "👥", "Aktivitas"],
    ["mein",      "🔒", "Mein Bereich"],
  ];

  if ((auth.enabled && !authReady) || !ready) return (
    <div style={{ height: "100vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", background: P, color: G, fontFamily: "Inter, sans-serif", gap: 14 }}>
      <Wappen size={56} hero />
      <div style={{ fontSize: 14 }}>{auth.enabled && !authReady ? "Anmeldung wird geprüft …" : "Lade gemeinsame Corpsdaten …"}</div>
    </div>
  );

  if (!authed) return <Login onLocalLogin={handleLogin} />;

  const navInner = (
    <>
      <div style={{ padding: "20px 16px 16px", borderBottom: "1px solid rgba(200,164,75,0.2)", display: "flex", gap: 11, alignItems: "center" }}>
        <Wappen size={38} />
        <div>
          <div style={{ fontSize: 16, color: Au, fontFamily: "'Playfair Display', serif", fontWeight: 600, lineHeight: 1.15 }}>Alemannia-<br />Thuringia</div>
          <div style={{ fontSize: 9, color: "rgba(245,239,224,0.5)", marginTop: 4, letterSpacing: "0.1em", textTransform: "uppercase" }}>Hannover zu Magdeburg</div>
        </div>
      </div>

      <div style={{ padding: "12px 8px", flex: 1, overflowY: "auto" }}>
        {NAV.map(([id, icon, label]) => {
          const active = view === id || (id === "events" && view === "detail");
          return (
            <button key={id} onClick={() => { setView(id); if (id !== "detail") setSelId(null); setNavOpen(false); }} style={{
              display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%",
              padding: "11px 12px", marginBottom: 3, borderRadius: 6, border: "none",
              background: active ? "rgba(200,164,75,0.18)" : "transparent",
              color: active ? Au : "rgba(245,239,224,0.72)",
              fontSize: 13, fontWeight: active ? 600 : 400, cursor: "pointer", textAlign: "left",
            }}>
              <span style={{ display: "flex", alignItems: "center", gap: 9 }}><span style={{ width: 16, textAlign: "center" }}>{icon}</span>{label}</span>
              {id === "fuchs" && openTasks > 0 && <span style={{ background: R, color: "white", fontSize: 10, fontWeight: 700, borderRadius: 10, padding: "1px 6px", minWidth: 18, textAlign: "center" }}>{openTasks}</span>}
            </button>
          );
        })}
        <button onClick={() => { newEv(); setNavOpen(false); }} style={{ display: "flex", alignItems: "center", gap: 6, width: "100%", padding: "11px 12px", marginTop: 12, borderRadius: 6, border: "none", background: Au, color: G, fontSize: 13, fontWeight: 700, cursor: "pointer" }}>＋ Neue Veranstaltung</button>
      </div>

      <div style={{ padding: "12px 14px", borderTop: "1px solid rgba(200,164,75,0.12)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
          <Avatar name={me?.name} size={26} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 12, color: Au, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{me?.name}</div>
            <div style={{ fontSize: 9, color: "rgba(245,239,224,0.4)" }}>angemeldet</div>
          </div>
          <button onClick={handleLogout} title="Abmelden" style={{ background: "none", border: "1px solid rgba(200,164,75,0.25)", color: "rgba(245,239,224,0.7)", borderRadius: 5, padding: "3px 8px", fontSize: 10, cursor: "pointer" }}>Abmelden</button>
        </div>
        <button onClick={reloadAll} style={{ width: "100%", background: "rgba(255,255,255,0.06)", border: "1px solid rgba(200,164,75,0.25)", color: "rgba(245,239,224,0.8)", borderRadius: 6, padding: "8px", fontSize: 11, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}>
          <span style={{ display: "inline-block", transform: syncing ? "rotate(360deg)" : "none", transition: "transform 0.6s" }}>↻</span>
          {syncing ? "Synchronisiere…" : "Daten synchronisieren"}
        </button>
        <div style={{ fontSize: 9, color: "rgba(245,239,224,0.35)", marginTop: 7, lineHeight: 1.5, textAlign: "center" }}>
          {isCloudEnabled ? "Gemeinsame Cloud · alle Aktiven" : "Lokal auf diesem Gerät"}<br />
          {lastSync ? `Stand ${new Date(lastSync).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })} Uhr` : ""}
        </div>
      </div>
    </>
  );

  const content = (
    <main style={{ flex: 1, overflowY: "auto", width: "100%", minWidth: 0 }}>
      {view === "dashboard" && <Dashboard {...{ events, tasks, members, pauk, onOpen: openEv, onNew: newEv, setView }} />}
      {view === "kalender"  && <Kalender events={events} onOpen={openEv} onNew={newEv} />}
      {(view === "events" || (view === "detail" && !ev)) && <EventList events={events} onOpen={openEv} onNew={newEv} />}
      {view === "detail" && ev && <EventDetail event={ev} update={p => updEv(ev.id, p)} onDelete={() => delEv(ev.id)} phase={phase} setPhase={setPhase} members={aktive} tasks={tasks} setTasks={setTasks} />}
      {view === "fuchs"     && <FuchsBoard tasks={tasks} setTasks={setTasks} events={events} members={members} />}
      {view === "pauk"      && <Paukplan members={aktive} pauk={pauk} setPauk={setPauk} editingRef={editingRef} />}
      {view === "wiki"      && <Wiki wiki={wiki} setWiki={setWiki} editingRef={editingRef} me={me} />}
      {view === "mein"      && <MeinBereich me={me} priv={priv} setPriv={setPriv} editingRef={editingRef} />}
      {view === "aktivitas" && <Aktivitas members={members} setMembers={setMembers} config={config} setConfig={setConfig} data={{ members, events, tasks, pauk, wiki }} onImport={(d) => { setMembers(d.members||[]); setEvents(d.events||[]); setTasks(d.tasks||[]); setPauk(d.pauk||{}); setWiki(d.wiki||DEFAULT_WIKI); }} />}
    </main>
  );

  // ─── Handy-Ansicht: Top-Bar + ausklappbare Navigation ───
  if (isMobile) return (
    <div style={{ display: "flex", flexDirection: "column", height: "100vh", fontFamily: "'Inter', sans-serif", background: P, overflow: "hidden" }}>
      <div style={{ height: 4, display: "flex", flexShrink: 0 }}>
        <div style={{ flex: 1, background: GR }} /><div style={{ flex: 1, background: R }} /><div style={{ flex: 1, background: Au }} />
      </div>
      <header style={{ background: G, display: "flex", alignItems: "center", gap: 11, padding: "9px 13px", flexShrink: 0 }}>
        <button onClick={() => setNavOpen(true)} aria-label="Menü" style={{ background: "rgba(255,255,255,0.08)", border: "1px solid rgba(200,164,75,0.3)", color: Au, borderRadius: 8, width: 40, height: 40, fontSize: 18, cursor: "pointer", flexShrink: 0 }}>☰</button>
        <Wappen size={28} />
        <div style={{ flex: 1, minWidth: 0, fontSize: 15, color: Au, fontFamily: "'Playfair Display', serif", fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>Alemannia-Thuringia</div>
        <Avatar name={me?.name} size={30} />
      </header>
      {navOpen && (
        <div onClick={() => setNavOpen(false)} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.45)", zIndex: 60, display: "flex" }}>
          <nav onClick={e => e.stopPropagation()} style={{ width: 268, maxWidth: "84%", background: G, height: "100%", display: "flex", flexDirection: "column", boxShadow: "2px 0 24px rgba(0,0,0,0.45)" }}>{navInner}</nav>
        </div>
      )}
      {content}
    </div>
  );

  // ─── Desktop-Ansicht: feste Seitenleiste ───
  return (
    <div style={{ display: "flex", height: "100vh", fontFamily: "'Inter', sans-serif", background: P, overflow: "hidden" }}>
      <div style={{ width: 6, display: "flex", flexDirection: "column", flexShrink: 0 }}>
        <div style={{ flex: 1, background: GR }} /><div style={{ flex: 1, background: R }} /><div style={{ flex: 1, background: Au }} />
      </div>
      <nav style={{ width: 226, background: G, display: "flex", flexDirection: "column", flexShrink: 0 }}>{navInner}</nav>
      {content}
    </div>
  );
}

/* ════════════════ DASHBOARD ════════════════ */
function Dashboard({ events, tasks, members, pauk, onOpen, onNew, setView }) {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const upcoming = events.filter(e => e.status !== "abgeschlossen" && e.date && new Date(e.date) >= today).sort((a, b) => a.date.localeCompare(b.date));
  const wk = weekKey(new Date());
  const wkLog = pauk[wk] || {};
  const aktive = members.filter(m => m.aktiv !== false);
  const paukTotal = aktive.reduce((s, m) => s + ((wkLog[m.id] || []).filter(Boolean).length), 0);
  const erfuellt = aktive.filter(m => (wkLog[m.id] || []).filter(Boolean).length >= sollFor(m.status)).length;

  const stats = [
    { label: "Anstehende Veranstaltungen", value: upcoming.length, color: "#1D4ED8", go: "kalender" },
    { label: "Offene Fuchs-Aufgaben", value: tasks.filter(t => t.status !== "erledigt").length, color: R, go: "fuchs" },
    { label: "Paukeinheiten (Woche)", value: paukTotal, color: GR, go: "pauk" },
    { label: "Aktive Corpsbrüder", value: aktive.length, color: Au, go: "aktivitas" },
  ];

  return (
    <div className="catp-pad" style={{ padding: "38px 46px", maxWidth: 980 }}>
      <div style={{ marginBottom: 28, display: "flex", alignItems: "center", gap: 18 }}>
        <Wappen size={58} hero />
        <div>
          <div style={{ fontSize: 10, color: G, letterSpacing: "0.16em", textTransform: "uppercase", opacity: 0.55, marginBottom: 5 }}>Seniorats-Workspace</div>
          <h1 style={{ fontFamily: "'Playfair Display', serif", fontSize: 30, color: G, margin: 0, lineHeight: 1.15 }}>Corps Alemannia-Thuringia</h1>
          <div style={{ fontSize: 13, color: "#6B7280", marginTop: 3 }}>Hannover zu Magdeburg · Editharing 34, 39108 Magdeburg</div>
        </div>
      </div>

      <div className="catp-grid-stats" style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 12, marginBottom: 28 }}>
        {stats.map(s => (
          <div key={s.label} onClick={() => setView(s.go)} style={{ ...card, padding: "16px 18px", cursor: "pointer" }}>
            <div style={{ fontSize: 30, fontWeight: 600, color: s.color, fontFamily: "'Playfair Display', serif" }}>{s.value}</div>
            <div style={{ fontSize: 11, color: "#9CA3AF", marginTop: 2 }}>{s.label}</div>
          </div>
        ))}
      </div>

      <div className="catp-grid-2col" style={{ display: "grid", gridTemplateColumns: "1fr 300px", gap: 22 }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
            <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: 18, color: G, margin: 0 }}>Anstehende Veranstaltungen</h2>
            <button onClick={onNew} style={btnP}>+ Neu</button>
          </div>
          {upcoming.length === 0 ? (
            <div style={{ ...card, textAlign: "center", padding: "40px 20px", color: "#9CA3AF", fontSize: 13 }}>
              <div style={{ fontSize: 30, marginBottom: 8, opacity: 0.4 }}>🗓</div>
              Keine datierte Veranstaltung geplant. <button onClick={onNew} style={{ background: "none", border: "none", color: "#8a7330", cursor: "pointer", fontWeight: 600 }}>Jetzt anlegen →</button>
            </div>
          ) : upcoming.slice(0, 6).map(e => <EvRow key={e.id} e={e} onClick={() => onOpen(e.id)} />)}
        </div>
        <div>
          <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: 18, color: G, margin: "0 0 14px" }}>⚔ Paukstand der Woche</h2>
          <div style={{ ...card, padding: "16px 18px" }}>
            <div style={{ fontSize: 12, color: "#6B7280", marginBottom: 4 }}>Pflicht: 4× / Woche · iaCB 1× · {wk}</div>
            <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginBottom: 12 }}>
              <span style={{ fontFamily: "'Playfair Display', serif", fontSize: 26, color: GR }}>{erfuellt}</span>
              <span style={{ fontSize: 12, color: "#9CA3AF" }}>von {aktive.length} Aktiven haben das Soll erfüllt</span>
            </div>
            <div style={{ height: 8, background: "#F3F4F6", borderRadius: 6, overflow: "hidden" }}>
              <div style={{ width: `${aktive.length ? (erfuellt / aktive.length) * 100 : 0}%`, height: "100%", background: GR }} />
            </div>
            <button onClick={() => setView("pauk")} style={{ ...btnG, marginTop: 14, width: "100%" }}>Paukplan öffnen</button>
          </div>
        </div>
      </div>
    </div>
  );
}
function EvRow({ e, onClick }) {
  const done = e.status === "abgeschlossen";
  const ph = PHASEN.find(p => p.id === (e.status === "idee" ? "p1" : e.status === "abgeschlossen" ? "p3" : "p2"));
  return (
    <div onClick={onClick} style={{ ...card, padding: "12px 16px", cursor: "pointer", display: "flex", alignItems: "center", gap: 14, marginBottom: 8, opacity: done ? 0.7 : 1 }}>
      <div style={{ width: 44, textAlign: "center", flexShrink: 0 }}>
        <div style={{ fontFamily: "'Playfair Display', serif", fontSize: 20, color: G, lineHeight: 1 }}>{e.date ? new Date(e.date + "T12:00").getDate() : "–"}</div>
        <div style={{ fontSize: 9, color: "#9CA3AF", textTransform: "uppercase" }}>{e.date ? new Date(e.date + "T12:00").toLocaleDateString("de-DE", { month: "short" }) : ""}</div>
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontWeight: 600, color: D, fontSize: 14, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{done && "✓ "}{e.title}</div>
        <div style={{ fontSize: 11, color: "#9CA3AF", marginTop: 2 }}>{e.ort}{e.uhrzeit ? ` · ${e.uhrzeit} Uhr` : ""}</div>
      </div>
      <Badge map={TYPES} k={e.type} />
      <span style={{ fontSize: 10, color: "#9CA3AF", background: "#F3F4F6", borderRadius: 6, padding: "2px 8px", whiteSpace: "nowrap" }}>Phase {ph?.nr}</span>
    </div>
  );
}

/* ════════════════ TERMINKALENDER ════════════════ */
function Kalender({ events, onOpen, onNew }) {
  const [cur, setCur] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const year = cur.getFullYear(), month = cur.getMonth();
  const first = new Date(year, month, 1);
  const startPad = (first.getDay() + 6) % 7;
  const daysIn = new Date(year, month + 1, 0).getDate();
  const cells = [];
  for (let i = 0; i < startPad; i++) cells.push(null);
  for (let d = 1; d <= daysIn; d++) cells.push(d);
  const evByDay = {};
  events.forEach(e => { if (e.date) { const dt = new Date(e.date + "T12:00"); if (dt.getFullYear() === year && dt.getMonth() === month) (evByDay[dt.getDate()] = evByDay[dt.getDate()] || []).push(e); } });
  const todayN = (new Date().getFullYear() === year && new Date().getMonth() === month) ? new Date().getDate() : -1;
  const sortedUp = events.filter(e => e.date).sort((a, b) => a.date.localeCompare(b.date));

  return (
    <div className="catp-pad" style={{ padding: "34px 40px", maxWidth: 1040 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 22 }}>
        <h1 style={{ fontFamily: "'Playfair Display', serif", fontSize: 26, color: G, margin: 0 }}>🗓 Terminkalender</h1>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <button onClick={() => setCur(new Date(year, month - 1, 1))} style={iSm}>‹</button>
          <span style={{ fontSize: 15, fontWeight: 600, color: G, minWidth: 150, textAlign: "center" }}>{cur.toLocaleDateString("de-DE", { month: "long", year: "numeric" })}</span>
          <button onClick={() => setCur(new Date(year, month + 1, 1))} style={iSm}>›</button>
          <button onClick={onNew} style={{ ...btnP, marginLeft: 8 }}>+ Termin</button>
        </div>
      </div>

      <div className="catp-scrollx" style={{ ...card, padding: 14, marginBottom: 24 }}>
       <div style={{ minWidth: 560 }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(7,1fr)", gap: 6, marginBottom: 6 }}>
          {WD.map(d => <div key={d} style={{ textAlign: "center", fontSize: 11, fontWeight: 700, color: "#9CA3AF", textTransform: "uppercase" }}>{d}</div>)}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(7,1fr)", gap: 6 }}>
          {cells.map((d, i) => (
            <div key={i} style={{ minHeight: 84, borderRadius: 8, border: d === todayN ? `2px solid ${Au}` : "1px solid #F0EDE4", background: d ? "white" : "transparent", padding: 6 }}>
              {d && <>
                <div style={{ fontSize: 12, fontWeight: d === todayN ? 700 : 500, color: d === todayN ? "#8a7330" : "#6B7280", marginBottom: 3 }}>{d}</div>
                {(evByDay[d] || []).map(e => (
                  <div key={e.id} onClick={() => onOpen(e.id)} title={e.title} style={{ fontSize: 10, fontWeight: 600, color: "white", background: TYPES[e.type]?.color || G, borderRadius: 4, padding: "2px 5px", marginBottom: 3, cursor: "pointer", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{e.uhrzeit ? e.uhrzeit + " " : ""}{e.title}</div>
                ))}
              </>}
            </div>
          ))}
        </div>
       </div>
      </div>

      <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: 17, color: G, margin: "0 0 12px" }}>Alle Termine</h2>
      {sortedUp.length === 0 ? <div style={{ color: "#9CA3AF", fontSize: 13 }}>Noch keine datierten Veranstaltungen.</div>
        : sortedUp.map(e => <EvRow key={e.id} e={e} onClick={() => onOpen(e.id)} />)}
    </div>
  );
}

/* ════════════════ VERANSTALTUNGSLISTE ════════════════ */
function EventList({ events, onOpen, onNew }) {
  const [filter, setFilter] = useState("alle");
  const groups = { idee: "Phase I – Grundidee", planung: "Phase II – Planung", abgeschlossen: "Phase III – Abgeschlossen" };
  const list = filter === "alle" ? events : events.filter(e => e.status === filter);
  return (
    <div className="catp-pad" style={{ padding: "34px 40px", maxWidth: 960 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
        <h1 style={{ fontFamily: "'Playfair Display', serif", fontSize: 26, color: G, margin: 0 }}>📋 Veranstaltungen</h1>
        <button onClick={onNew} style={btnP}>+ Neue Veranstaltung</button>
      </div>
      <p style={{ fontSize: 13, color: "#6B7280", marginTop: 0, marginBottom: 18 }}>Jede Veranstaltung durchläuft drei Phasen: Grundidee → explizite Planung → Auswertung.</p>
      <div style={{ display: "flex", gap: 7, marginBottom: 20 }}>
        {[["alle", "Alle"], ["idee", "Grundidee"], ["planung", "In Planung"], ["abgeschlossen", "Abgeschlossen"]].map(([k, l]) => (
          <button key={k} onClick={() => setFilter(k)} style={{ ...iSm, background: filter === k ? G : "white", color: filter === k ? "white" : "#6B7280", border: filter === k ? "none" : "1px solid #E5E7EB", fontWeight: 600 }}>{l}</button>
        ))}
      </div>
      {list.length === 0 ? (
        <div style={{ ...card, textAlign: "center", padding: "48px 20px", color: "#9CA3AF" }}>
          <div style={{ fontSize: 32, marginBottom: 10, opacity: 0.4 }}>📋</div>
          Keine Veranstaltungen. <button onClick={onNew} style={{ background: "none", border: "none", color: "#8a7330", cursor: "pointer", fontWeight: 600 }}>Erste anlegen →</button>
        </div>
      ) : (
        Object.entries(groups).map(([k, label]) => {
          const items = list.filter(e => e.status === k);
          if (!items.length) return null;
          return (
            <div key={k} style={{ marginBottom: 22 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: G, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 10 }}>{label} · {items.length}</div>
              {items.map(e => <EvRow key={e.id} e={e} onClick={() => onOpen(e.id)} />)}
            </div>
          );
        })
      )}
    </div>
  );
}

/* ════════════════ VERANSTALTUNGS-DETAIL (3 Phasen) ════════════════ */
function EventDetail({ event: e, update, onDelete, phase, setPhase, members, tasks, setTasks }) {
  const f = (k, v) => update({ [k]: v });
  const setRow = (key, id, patch) => f(key, e[key].map(r => r.id === id ? { ...r, ...patch } : r));
  const addRow = (key, row) => f(key, [...(e[key] || []), row]);
  const delRow = (key, id) => f(key, e[key].filter(r => r.id !== id));

  return (
    <div className="catp-pad" style={{ padding: "30px 40px", maxWidth: 880 }}>
      {/* Kopf */}
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 14, marginBottom: 6 }}>
        <input value={e.title} onChange={x => f("title", x.target.value)} style={{ fontFamily: "'Playfair Display', serif", fontSize: 26, color: G, border: "none", background: "transparent", outline: "none", width: "100%" }} />
        <DelBtn onClick={onDelete} />
      </div>
      <div style={{ display: "flex", gap: 10, alignItems: "center", marginBottom: 22, flexWrap: "wrap" }}>
        <select value={e.type} onChange={x => f("type", x.target.value)} style={iSm}>{Object.entries(TYPES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select>
        <select value={e.status} onChange={x => f("status", x.target.value)} style={iSm}>
          <option value="idee">Status: Grundidee</option><option value="planung">Status: In Planung</option><option value="abgeschlossen">Status: Abgeschlossen</option>
        </select>
        {e.date && <span style={{ fontSize: 12, color: "#6B7280" }}>📅 {fmtDate(e.date)}{e.uhrzeit ? ` · ${e.uhrzeit} Uhr` : ""}</span>}
      </div>

      {/* Phasen-Reiter */}
      <div style={{ display: "flex", gap: 0, marginBottom: 22, borderBottom: "2px solid #E8E4D9" }}>
        {PHASEN.map(p => (
          <button key={p.id} onClick={() => setPhase(p.id)} style={{
            background: "none", border: "none", cursor: "pointer", padding: "10px 18px", marginBottom: -2,
            borderBottom: phase === p.id ? `2px solid ${Au}` : "2px solid transparent",
            color: phase === p.id ? G : "#9CA3AF", textAlign: "left",
          }}>
            <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
              <span style={{ fontFamily: "'Playfair Display', serif", fontSize: 15, fontWeight: 600 }}>{p.nr}</span>
              <div><div style={{ fontSize: 13, fontWeight: 600 }}>{p.label}</div><div style={{ fontSize: 10, opacity: 0.7 }}>{p.sub}</div></div>
            </div>
          </button>
        ))}
      </div>

      {/* ─── PHASE I ─── */}
      {phase === "p1" && (
        <Box title="Grundidee & grobe Planung">
          <div className="catp-grid-3col" style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12, marginBottom: 14 }}>
            <div><span style={lbl}>Datum</span><input type="date" value={e.date} onChange={x => f("date", x.target.value)} style={iFull} /></div>
            <div><span style={lbl}>Uhrzeit</span><input value={e.uhrzeit} onChange={x => f("uhrzeit", x.target.value)} style={iFull} placeholder="z. B. 20:00" /></div>
            <div><span style={lbl}>Ort</span><input value={e.ort} onChange={x => f("ort", x.target.value)} style={iFull} /></div>
          </div>
          <div style={{ marginBottom: 14 }}><span style={lbl}>Grundidee / Ziel der Veranstaltung</span><textarea value={e.idee} onChange={x => f("idee", x.target.value)} style={iTA} placeholder="Worum geht es? Anlass, Ziel, Charakter der Veranstaltung …" /></div>
          <div style={{ marginBottom: 14 }}><span style={lbl}>Zielgruppe / Gäste (grob)</span><input value={e.zielgruppe} onChange={x => f("zielgruppe", x.target.value)} style={iFull} placeholder="z. B. Aktive, Kartellcorps, AHV, Damen …" /></div>
          <div><span style={lbl}>Erste Notizen / offene Fragen</span><textarea value={e.p1notes} onChange={x => f("p1notes", x.target.value)} style={iTA} placeholder="Stichpunkte, Ideen, was noch geklärt werden muss …" /></div>
        </Box>
      )}

      {/* ─── PHASE II ─── */}
      {phase === "p2" && <>
        {/* Verfügbare Aktive */}
        <Box title="Verfügbare Aktive & Funktionen" right={<AddBtn onClick={() => addRow("aktive", { id: uid(), name: "", funktion: "", zugesagt: false })} label="+ Aktiver" />}>
          {members.length > 0 && <div style={{ fontSize: 11, color: "#9CA3AF", marginBottom: 10 }}>Tipp: Namen aus der Aktivitas: {members.map(m => m.name).filter(Boolean).join(", ") || "—"}</div>}
          {(e.aktive || []).length === 0 ? <Empty t="Noch keine Aktiven eingeteilt." /> :
            (e.aktive).map(a => (
              <div key={a.id} style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 7 }}>
                <input type="checkbox" checked={a.zugesagt} onChange={x => setRow("aktive", a.id, { zugesagt: x.target.checked })} style={{ width: 16, height: 16, accentColor: GR }} />
                <input value={a.name} onChange={x => setRow("aktive", a.id, { name: x.target.value })} list="memberlist" style={{ ...iFull, flex: 1 }} placeholder="Name" />
                <input value={a.funktion} onChange={x => setRow("aktive", a.id, { funktion: x.target.value })} style={{ ...iFull, flex: 1 }} placeholder="Funktion / Aufgabe" />
                <DelBtn onClick={() => delRow("aktive", a.id)} />
              </div>
            ))}
          <datalist id="memberlist">{members.map(m => <option key={m.id} value={m.name} />)}</datalist>
        </Box>

        {/* Einkaufsliste */}
        <Box title="Einkaufsliste" right={<AddBtn onClick={() => addRow("einkauf", { id: uid(), artikel: "", menge: "", wer: "", erledigt: false })} label="+ Artikel" />}>
          {(e.einkauf || []).length === 0 ? <Empty t="Einkaufsliste ist leer." /> :
            <div>
              <div style={{ display: "grid", gridTemplateColumns: "24px 1fr 110px 120px 24px", gap: 8, fontSize: 10, fontWeight: 700, color: "#9CA3AF", textTransform: "uppercase", marginBottom: 6, padding: "0 2px" }}>
                <span></span><span>Artikel</span><span>Menge</span><span>Wer</span><span></span>
              </div>
              {(e.einkauf).map(it => (
                <div key={it.id} style={{ display: "grid", gridTemplateColumns: "24px 1fr 110px 120px 24px", gap: 8, alignItems: "center", marginBottom: 6 }}>
                  <input type="checkbox" checked={it.erledigt} onChange={x => setRow("einkauf", it.id, { erledigt: x.target.checked })} style={{ width: 16, height: 16, accentColor: GR }} />
                  <input value={it.artikel} onChange={x => setRow("einkauf", it.id, { artikel: x.target.value })} style={{ ...iFull, textDecoration: it.erledigt ? "line-through" : "none", color: it.erledigt ? "#9CA3AF" : D }} placeholder="z. B. Bier (Fass)" />
                  <input value={it.menge} onChange={x => setRow("einkauf", it.id, { menge: x.target.value })} style={iFull} placeholder="Menge" />
                  <input value={it.wer} onChange={x => setRow("einkauf", it.id, { wer: x.target.value })} style={iFull} placeholder="Name" />
                  <DelBtn onClick={() => delRow("einkauf", it.id)} />
                </div>
              ))}
            </div>}
        </Box>

        {/* Ablaufplan */}
        <Box title="Ablaufplan" right={<AddBtn onClick={() => addRow("ablauf", { id: uid(), zeit: "", punkt: "", wer: "" })} label="+ Punkt" />}>
          {(e.ablauf || []).length === 0 ? <Empty t="Noch kein Ablauf festgelegt." /> :
            (e.ablauf).map(a => (
              <div key={a.id} style={{ display: "grid", gridTemplateColumns: "90px 1fr 130px 24px", gap: 8, alignItems: "center", marginBottom: 6 }}>
                <input value={a.zeit} onChange={x => setRow("ablauf", a.id, { zeit: x.target.value })} style={iFull} placeholder="Zeit" />
                <input value={a.punkt} onChange={x => setRow("ablauf", a.id, { punkt: x.target.value })} style={iFull} placeholder="Programmpunkt" />
                <input value={a.wer} onChange={x => setRow("ablauf", a.id, { wer: x.target.value })} style={iFull} placeholder="Zuständig" />
                <DelBtn onClick={() => delRow("ablauf", a.id)} />
              </div>
            ))}
        </Box>

        {/* Gästeliste */}
        <Box title="Gästeliste" right={<AddBtn onClick={() => addRow("gaeste", { id: uid(), name: "", anzahl: "", kontakt: "", zugesagt: false })} label="+ Gast" />}>
          {(e.gaeste || []).length === 0 ? <Empty t="Noch keine Gäste eingetragen." /> :
            (e.gaeste).map(g => (
              <div key={g.id} style={{ display: "grid", gridTemplateColumns: "24px 1fr 70px 1fr 24px", gap: 8, alignItems: "center", marginBottom: 6 }}>
                <input type="checkbox" checked={g.zugesagt} onChange={x => setRow("gaeste", g.id, { zugesagt: x.target.checked })} title="zugesagt" style={{ width: 16, height: 16, accentColor: GR }} />
                <input value={g.name} onChange={x => setRow("gaeste", g.id, { name: x.target.value })} style={iFull} placeholder="Corps / Person" />
                <input value={g.anzahl} onChange={x => setRow("gaeste", g.id, { anzahl: x.target.value })} style={iFull} placeholder="Anz." />
                <input value={g.kontakt} onChange={x => setRow("gaeste", g.id, { kontakt: x.target.value })} style={iFull} placeholder="Kontakt" />
                <DelBtn onClick={() => delRow("gaeste", g.id)} />
              </div>
            ))}
          <div style={{ fontSize: 11, color: "#9CA3AF", marginTop: 8 }}>Häkchen = hat zugesagt</div>
        </Box>

        {/* Einladung */}
        <Box title="Einladungstext" right={!e.einladung && <button onClick={() => f("einladung", `Betrifft: ${e.title}\n\nLiebe Corpsbrüder,\n\nhiermit laden wir Euch herzlich zu „${e.title}"\ndes Corps Alemannia-Thuringia Hannover zu Magdeburg\nam ${fmtDate(e.date) || "[Datum]"} um ${e.uhrzeit || "[Uhrzeit]"} Uhr\nin ${e.ort || "[Ort]"} ein.\n\nCouleur wird erbeten.\nUm Rückmeldung bis [Frist] wird gebeten.\n\nIn corpsstudentischer Verbundenheit\n[Senior], Senior`)} style={{ ...iSm, color: "#8a7330", border: `1px dashed ${Au}` }}>Vorlage einfügen</button>}>
          <textarea value={e.einladung} onChange={x => f("einladung", x.target.value)} style={{ ...iTA, minHeight: 150 }} placeholder="Einladungstext verfassen …" />
        </Box>
      </>}

      {/* ─── PHASE III ─── */}
      {phase === "p3" && <>
        <Box title="Auswertung">
          <div style={{ marginBottom: 14 }}><span style={lbl}>Was lief gut?</span><textarea value={e.gutLief} onChange={x => f("gutLief", x.target.value)} style={iTA} /></div>
          <div style={{ marginBottom: 14 }}><span style={lbl}>Was lief schlecht / Verbesserungen?</span><textarea value={e.schlechtLief} onChange={x => f("schlechtLief", x.target.value)} style={iTA} /></div>
          <div><span style={lbl}>Tipps für die nächste Charge</span><textarea value={e.tipps} onChange={x => f("tipps", x.target.value)} style={iTA} /></div>
        </Box>
        <Box title="Dokumente & Fotos (Cloud-Links)" right={<AddBtn onClick={() => addRow("dokumente", { id: uid(), titel: "", url: "" })} label="+ Link" />}>
          <div style={{ fontSize: 11, color: "#9CA3AF", marginBottom: 10 }}>Dateien werden in eurer Cloud (Drive/Nextcloud) abgelegt – hier verlinkt.</div>
          {(e.dokumente || []).length === 0 ? <Empty t="Noch keine Dokumente verlinkt." /> :
            (e.dokumente).map(d => (
              <div key={d.id} style={{ display: "grid", gridTemplateColumns: "1fr 1.4fr 24px", gap: 8, alignItems: "center", marginBottom: 6 }}>
                <input value={d.titel} onChange={x => setRow("dokumente", d.id, { titel: x.target.value })} style={iFull} placeholder="Titel (z. B. Protokoll)" />
                <input value={d.url} onChange={x => setRow("dokumente", d.id, { url: x.target.value })} style={iFull} placeholder="https://…" />
                <DelBtn onClick={() => delRow("dokumente", d.id)} />
              </div>
            ))}
          {(e.dokumente || []).filter(d => d.url).length > 0 && <div style={{ marginTop: 12, display: "flex", flexWrap: "wrap", gap: 8 }}>{e.dokumente.filter(d => d.url).map(d => <a key={d.id} href={d.url} target="_blank" rel="noreferrer" style={{ fontSize: 12, color: "#8a7330", background: "#FAF6EC", border: `1px solid ${Au}55`, borderRadius: 6, padding: "4px 10px", textDecoration: "none" }}>↗ {d.titel || "Link"}</a>)}</div>}
        </Box>
      </>}
    </div>
  );
}
const Empty = ({ t }) => <div style={{ fontSize: 12, color: "#C4C0B5", padding: "8px 2px", fontStyle: "italic" }}>{t}</div>;

/* ════════════════ FUCHS-AUFGABEN (Board) ════════════════ */
function FuchsBoard({ tasks, setTasks, events, members }) {
  const [modal, setModal] = useState(null); // task or "new"
  const [form, setForm] = useState(mkTask());
  const fuchsNames = members.filter(m => m.status === "Fuchs").map(m => m.name).filter(Boolean);

  const openNew  = () => { setForm(mkTask()); setModal("new"); };
  const openEdit = (t) => { setForm(t); setModal(t.id); };
  const save = () => { if (!form.titel.trim()) return; setTasks(p => modal === "new" ? [{ ...form }, ...p] : p.map(t => t.id === form.id ? { ...form } : t)); setModal(null); };
  const del  = (id) => setTasks(p => p.filter(t => t.id !== id));
  const advance = (t) => { const order = ["offen", "in_bearbeitung", "erledigt"]; const next = order[(order.indexOf(t.status) + 1) % order.length]; setTasks(p => p.map(x => x.id === t.id ? { ...x, status: next } : x)); };

  return (
    <div className="catp-pad" style={{ padding: "34px 40px" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
        <h1 style={{ fontFamily: "'Playfair Display', serif", fontSize: 26, color: G, margin: 0 }}>🦊 Fuchs-Aufgaben</h1>
        <button onClick={openNew} style={btnP}>+ Aufgabe</button>
      </div>
      <p style={{ fontSize: 13, color: "#6B7280", marginTop: 0, marginBottom: 22 }}>Aufgabenübersicht für die Füchse – per Klick in die nächste Spalte verschieben.</p>

      <div className="catp-grid-3col" style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 16 }}>
        {TASKCOLS.map(col => {
          const items = tasks.filter(t => t.status === col.id);
          return (
            <div key={col.id} style={{ background: "#FAF8F2", borderRadius: 10, border: "1px solid #ECE7DA", padding: 12 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 7, marginBottom: 12, paddingLeft: 2 }}>
                <span style={{ width: 9, height: 9, borderRadius: "50%", background: col.color }} />
                <span style={{ fontSize: 12, fontWeight: 700, color: col.color, textTransform: "uppercase", letterSpacing: "0.06em" }}>{col.label}</span>
                <span style={{ fontSize: 11, color: "#9CA3AF" }}>{items.length}</span>
              </div>
              {items.length === 0 && <div style={{ fontSize: 11, color: "#C4C0B5", padding: "14px 4px", textAlign: "center" }}>—</div>}
              {items.map(t => {
                const evT = events.find(e => e.id === t.eventId)?.title;
                const days = t.deadline ? Math.ceil((new Date(t.deadline + "T12:00") - Date.now()) / 864e5) : null;
                return (
                  <div key={t.id} style={{ ...card, padding: "11px 13px", marginBottom: 9, borderLeft: `3px solid ${PRIO[t.prio]?.dot}` }}>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 8, marginBottom: 6 }}>
                      <span style={{ fontSize: 13, fontWeight: 600, color: D, textDecoration: t.status === "erledigt" ? "line-through" : "none" }}>{t.titel}</span>
                      <Badge map={PRIO} k={t.prio} />
                    </div>
                    {t.beschreibung && <div style={{ fontSize: 11, color: "#9CA3AF", marginBottom: 7, lineHeight: 1.5 }}>{t.beschreibung}</div>}
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center", marginBottom: 8 }}>
                      {t.assignee && <span style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 11, fontWeight: 600, color: G }}><Avatar name={t.assignee} size={18} />{t.assignee}</span>}
                      {evT && <span style={{ fontSize: 10, color: "#9CA3AF", background: "#F3F4F6", borderRadius: 8, padding: "1px 7px" }}>📋 {evT}</span>}
                      {days !== null && <span style={{ fontSize: 10, fontWeight: 600, color: days < 0 ? R : days <= 3 ? "#D97706" : "#9CA3AF" }}>{days < 0 ? `⚠ ${Math.abs(days)}d überf.` : days === 0 ? "📅 heute" : `📅 ${days}d`}</span>}
                    </div>
                    <div style={{ display: "flex", gap: 5 }}>
                      <button onClick={() => advance(t)} style={{ flex: 1, background: "none", border: `1px solid ${col.color}55`, color: col.color, borderRadius: 5, padding: "3px 6px", fontSize: 10, fontWeight: 600, cursor: "pointer" }}>{t.status === "erledigt" ? "↩ Öffnen" : "→ Weiter"}</button>
                      <button onClick={() => openEdit(t)} style={{ background: "none", border: "1px solid #E5E7EB", color: "#9CA3AF", borderRadius: 5, padding: "3px 8px", fontSize: 10, cursor: "pointer" }}>✎</button>
                      <DelBtn onClick={() => del(t.id)} />
                    </div>
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>

      {modal && (
        <Modal onClose={() => setModal(null)} title={modal === "new" ? "Neue Aufgabe" : "Aufgabe bearbeiten"}>
          <div style={{ display: "grid", gap: 11 }}>
            <div><span style={lbl}>Aufgabe *</span><input value={form.titel} onChange={x => setForm(p => ({ ...p, titel: x.target.value }))} style={iFull} autoFocus placeholder="Was muss der Fuchs tun?" /></div>
            <div><span style={lbl}>Beschreibung</span><textarea value={form.beschreibung} onChange={x => setForm(p => ({ ...p, beschreibung: x.target.value }))} style={{ ...iTA, minHeight: 60 }} /></div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 11 }}>
              <div><span style={lbl}>Fuchs</span><input value={form.assignee} onChange={x => setForm(p => ({ ...p, assignee: x.target.value }))} list="fuchslist" style={iFull} placeholder="Name" /><datalist id="fuchslist">{fuchsNames.map(n => <option key={n} value={n} />)}</datalist></div>
              <div><span style={lbl}>Priorität</span><select value={form.prio} onChange={x => setForm(p => ({ ...p, prio: x.target.value }))} style={iFull}>{Object.entries(PRIO).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></div>
              <div><span style={lbl}>Deadline</span><input type="date" value={form.deadline} onChange={x => setForm(p => ({ ...p, deadline: x.target.value }))} style={iFull} /></div>
              <div><span style={lbl}>Veranstaltung</span><select value={form.eventId || ""} onChange={x => setForm(p => ({ ...p, eventId: x.target.value }))} style={iFull}><option value="">— keine —</option>{events.map(e => <option key={e.id} value={e.id}>{e.title}</option>)}</select></div>
            </div>
            <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
              <button onClick={save} style={btnP}>Speichern</button>
              <button onClick={() => setModal(null)} style={btnG}>Abbrechen</button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

/* ════════════════ PAUKPLAN ════════════════ */
function Paukplan({ members, pauk, setPauk, editingRef }) {
  const [weekStart, setWeekStart] = useState(() => mondayOf(new Date()));
  const wk = weekKey(weekStart);
  const log = pauk[wk] || {};
  const days = WD.map((_, i) => { const d = new Date(weekStart); d.setDate(d.getDate() + i); return d; });

  const toggle = (mid, di) => {
    setPauk(prev => {
      const w = { ...(prev[wk] || {}) };
      const arr = [...(w[mid] || [false, false, false, false, false, false, false])];
      arr[di] = !arr[di];
      w[mid] = arr;
      return { ...prev, [wk]: w };
    });
  };
  const count = (mid) => (log[mid] || []).filter(Boolean).length;
  const semTotal = (mid) => Object.values(pauk).reduce((s, w) => s + ((w[mid] || []).filter(Boolean).length), 0);
  const wkTotal = members.reduce((s, m) => s + count(m.id), 0);
  const erfuellt = members.filter(m => count(m.id) >= sollFor(m.status)).length;
  const todayIdx = (() => { const t = mondayOf(new Date()); return t.getTime() === weekStart.getTime() ? (new Date().getDay() + 6) % 7 : -1; })();

  return (
    <div className="catp-pad" style={{ padding: "34px 40px", maxWidth: 920 }}
      onMouseEnter={() => { editingRef.current = true; }} onMouseLeave={() => { editingRef.current = false; }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
        <h1 style={{ fontFamily: "'Playfair Display', serif", fontSize: 26, color: G, margin: 0 }}>⚔ Paukplan</h1>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <button onClick={() => { const d = new Date(weekStart); d.setDate(d.getDate() - 7); setWeekStart(d); }} style={iSm}>‹</button>
          <span style={{ fontSize: 13, fontWeight: 600, color: G, minWidth: 130, textAlign: "center" }}>{wk}</span>
          <button onClick={() => { const d = new Date(weekStart); d.setDate(d.getDate() + 7); setWeekStart(d); }} style={iSm}>›</button>
          <button onClick={() => setWeekStart(mondayOf(new Date()))} style={{ ...iSm, marginLeft: 4 }}>Heute</button>
        </div>
      </div>
      <p style={{ fontSize: 13, color: "#6B7280", marginTop: 0, marginBottom: 20 }}>Pflicht: <b style={{ color: G }}>4× pro Woche</b> pauken · <b style={{ color: G }}>iaCB 1×</b> · Häkchen setzen, wer an welchem Tag gepaukt hat.</p>

      {/* Paukstand-Übersicht */}
      <div className="catp-grid-3col" style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 12, marginBottom: 20 }}>
        {[
          { l: "Paukeinheiten diese Woche", v: wkTotal, c: GR },
          { l: "Soll erfüllt", v: `${erfuellt} / ${members.length}`, c: Au },
          { l: "Ø Einheiten / Aktiver", v: members.length ? (wkTotal / members.length).toFixed(1) : "0", c: R },
        ].map(s => (
          <div key={s.l} style={{ ...card, padding: "14px 16px" }}>
            <div style={{ fontFamily: "'Playfair Display', serif", fontSize: 24, color: s.c }}>{s.v}</div>
            <div style={{ fontSize: 11, color: "#9CA3AF", marginTop: 2 }}>{s.l}</div>
          </div>
        ))}
      </div>

      {members.length === 0 ? (
        <div style={{ ...card, textAlign: "center", padding: "44px 20px", color: "#9CA3AF" }}>
          <div style={{ fontSize: 30, marginBottom: 8, opacity: 0.4 }}>⚔</div>
          Noch keine Aktiven angelegt. Lege sie unter <b>Aktivitas</b> an, dann erscheinen sie hier.
        </div>
      ) : (
        <div className="catp-scrollx" style={{ ...card }}>
         <div style={{ minWidth: 560 }}>
          <div style={{ display: "grid", gridTemplateColumns: "1fr repeat(7,42px) 64px 56px", alignItems: "center", background: G, color: P }}>
            <div style={{ padding: "10px 16px", fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em" }}>Aktiver</div>
            {days.map((d, i) => <div key={i} style={{ textAlign: "center", fontSize: 11, fontWeight: 600, color: i === todayIdx ? Au : "rgba(245,239,224,0.85)" }}>{WD[i]}<div style={{ fontSize: 9, opacity: 0.6 }}>{d.getDate()}</div></div>)}
            <div style={{ textAlign: "center", fontSize: 10, fontWeight: 700 }}>Woche</div>
            <div style={{ textAlign: "center", fontSize: 10, fontWeight: 700 }}>Sem.</div>
          </div>
          {members.map((m, idx) => {
            const soll = sollFor(m.status), c = count(m.id), ok = c >= soll;
            return (
              <div key={m.id} style={{ display: "grid", gridTemplateColumns: "1fr repeat(7,42px) 64px 56px", alignItems: "center", borderTop: "1px solid #F0EDE4", background: idx % 2 ? "#FCFBF7" : "white" }}>
                <div style={{ padding: "8px 16px", display: "flex", alignItems: "center", gap: 9, minWidth: 0 }}>
                  <Avatar name={m.name} size={26} />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 600, color: D, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{m.name || "—"}</div>
                    <div style={{ fontSize: 10, color: "#9CA3AF" }}>{m.status}</div>
                  </div>
                </div>
                {WD.map((_, di) => {
                  const on = (log[m.id] || [])[di];
                  return <div key={di} style={{ textAlign: "center" }}>
                    <button onClick={() => toggle(m.id, di)} style={{ width: 26, height: 26, borderRadius: 6, border: on ? "none" : "1.5px solid #E0DCCF", background: on ? GR : "white", color: "white", fontSize: 13, cursor: "pointer", lineHeight: 1 }}>{on ? "✓" : ""}</button>
                  </div>;
                })}
                <div style={{ textAlign: "center" }}><span style={{ fontSize: 12, fontWeight: 700, color: ok ? GR : c > 0 ? "#D97706" : "#C4C0B5" }}>{c}/{soll}</span>{ok && <span style={{ color: GR }}> ✓</span>}</div>
                <div style={{ textAlign: "center", fontSize: 12, color: "#6B7280", fontWeight: 600 }}>{semTotal(m.id)}</div>
              </div>
            );
          })}
         </div>
        </div>
      )}
    </div>
  );
}

/* ════════════════ CHARGEN-WIKI ════════════════ */
function Wiki({ wiki, setWiki, editingRef, me }) {
  const [filter, setFilter] = useState("alle");
  const [modal, setModal] = useState(null);
  const [form, setForm] = useState({ charge: "Allgemein", semester: "", author: "", title: "", content: "", dokumente: [] });
  useEffect(() => { editingRef.current = !!modal; return () => { editingRef.current = false; }; }, [modal, editingRef]);

  const openNew  = () => { setForm({ id: uid(), charge: "Allgemein", semester: "", author: me?.name || "", title: "", content: "", dokumente: [] }); setModal("new"); };
  const openEdit = (a) => { setForm({ ...a, dokumente: a.dokumente || [] }); setModal(a.id); };
  const save = () => { if (!form.title.trim()) return; setWiki(p => modal === "new" ? [{ ...form }, ...p] : p.map(a => a.id === form.id ? { ...form } : a)); setModal(null); };
  const del  = (id, title) => { if (window.confirm(`„${title}" löschen?`)) setWiki(p => p.filter(a => a.id !== id)); };
  const list = filter === "alle" ? wiki : wiki.filter(a => a.charge === filter);
  const chargeColor = { Senior: G, Consenior: R, Subsenior: "#1D4ED8", Fuchsmajor: "#92400E", Allgemein: "#6B7280" };

  return (
    <div className="catp-pad" style={{ padding: "34px 40px", maxWidth: 880 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
        <h1 style={{ fontFamily: "'Playfair Display', serif", fontSize: 26, color: G, margin: 0 }}>📖 Chargen-Wiki</h1>
        <button onClick={openNew} style={btnP}>+ Eintrag</button>
      </div>
      <p style={{ fontSize: 13, color: "#6B7280", marginTop: 0, marginBottom: 18 }}>Das Gedächtnis des Seniorats – Erfahrungen, Leitfäden und Dokumente von Senior, Consenior &amp; Subsenior. Übergabe an die nächste Charge.</p>

      <div style={{ display: "flex", gap: 7, marginBottom: 20, flexWrap: "wrap" }}>
        {["alle", ...CHARGEN].map(k => (
          <button key={k} onClick={() => setFilter(k)} style={{ ...iSm, background: filter === k ? G : "white", color: filter === k ? "white" : "#6B7280", border: filter === k ? "none" : "1px solid #E5E7EB", fontWeight: 600 }}>{k === "alle" ? "Alle" : k}</button>
        ))}
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {list.map(a => (
          <div key={a.id} style={{ ...card, overflow: "hidden", borderLeft: `4px solid ${chargeColor[a.charge] || "#6B7280"}` }}>
            <div style={{ padding: "12px 18px", borderBottom: "1px solid #F3F4F6", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                <span style={{ fontSize: 10, fontWeight: 700, color: "white", background: chargeColor[a.charge] || "#6B7280", borderRadius: 5, padding: "2px 8px", textTransform: "uppercase", letterSpacing: "0.04em", whiteSpace: "nowrap" }}>{a.charge}</span>
                <h3 style={{ fontFamily: "'Playfair Display', serif", fontSize: 15, color: G, margin: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{a.title}</h3>
                {a.semester && <span style={{ fontSize: 11, color: "#9CA3AF", whiteSpace: "nowrap" }}>· {a.semester}</span>}
              </div>
              <div style={{ display: "flex", gap: 6, alignItems: "center", flexShrink: 0 }}>
                <button onClick={() => openEdit(a)} style={{ ...iSm, padding: "3px 10px" }}>Bearbeiten</button>
                <DelBtn onClick={() => del(a.id, a.title)} />
              </div>
            </div>
            <pre style={{ padding: "13px 18px", margin: 0, fontSize: 13, color: "#374151", fontFamily: "'Inter', sans-serif", whiteSpace: "pre-wrap", lineHeight: 1.65 }}>{a.content}</pre>
            {(a.dokumente || []).filter(d => d.url).length > 0 && (
              <div style={{ padding: "0 18px 14px", display: "flex", flexWrap: "wrap", gap: 8 }}>
                {a.dokumente.filter(d => d.url).map(d => <a key={d.id} href={d.url} target="_blank" rel="noreferrer" style={{ fontSize: 12, color: "#8a7330", background: "#FAF6EC", border: `1px solid ${Au}55`, borderRadius: 6, padding: "4px 10px", textDecoration: "none" }}>↗ {d.titel || "Dokument"}</a>)}
              </div>
            )}
            {a.author && <div style={{ padding: "0 18px 12px", fontSize: 11, color: "#9CA3AF" }}>— {a.author}</div>}
          </div>
        ))}
      </div>

      {modal && (
        <Modal onClose={() => setModal(null)} title={modal === "new" ? "Neuer Wiki-Eintrag" : "Eintrag bearbeiten"} wide>
          <div style={{ display: "grid", gap: 11 }}>
            <div className="catp-grid-3col" style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 11 }}>
              <div><span style={lbl}>Charge</span><select value={form.charge} onChange={x => setForm(p => ({ ...p, charge: x.target.value }))} style={iFull}>{CHARGEN.map(c => <option key={c} value={c}>{c}</option>)}</select></div>
              <div><span style={lbl}>Semester</span><input value={form.semester} onChange={x => setForm(p => ({ ...p, semester: x.target.value }))} style={iFull} placeholder="z. B. SS 2026" /></div>
              <div><span style={lbl}>Verfasser</span><input value={form.author} onChange={x => setForm(p => ({ ...p, author: x.target.value }))} style={iFull} placeholder="Name" /></div>
            </div>
            <div><span style={lbl}>Titel *</span><input value={form.title} onChange={x => setForm(p => ({ ...p, title: x.target.value }))} style={{ ...iFull, fontWeight: 600 }} autoFocus /></div>
            <div><span style={lbl}>Inhalt</span><textarea value={form.content} onChange={x => setForm(p => ({ ...p, content: x.target.value }))} style={{ ...iTA, minHeight: 200 }} /></div>
            <div>
              <span style={lbl}>Dokumente verlinken (Cloud)</span>
              {(form.dokumente || []).map(d => (
                <div key={d.id} style={{ display: "grid", gridTemplateColumns: "1fr 1.4fr 24px", gap: 8, marginBottom: 6, alignItems: "center" }}>
                  <input value={d.titel} onChange={x => setForm(p => ({ ...p, dokumente: p.dokumente.map(z => z.id === d.id ? { ...z, titel: x.target.value } : z) }))} style={iFull} placeholder="Titel" />
                  <input value={d.url} onChange={x => setForm(p => ({ ...p, dokumente: p.dokumente.map(z => z.id === d.id ? { ...z, url: x.target.value } : z) }))} style={iFull} placeholder="https://…" />
                  <DelBtn onClick={() => setForm(p => ({ ...p, dokumente: p.dokumente.filter(z => z.id !== d.id) }))} />
                </div>
              ))}
              <AddBtn onClick={() => setForm(p => ({ ...p, dokumente: [...(p.dokumente || []), { id: uid(), titel: "", url: "" }] }))} label="+ Link" />
            </div>
            <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
              <button onClick={save} style={btnP}>Speichern</button>
              <button onClick={() => setModal(null)} style={btnG}>Abbrechen</button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

/* ════════════════ AKTIVITAS (Mitglieder + Backup) ════════════════ */
function Aktivitas({ members, setMembers, config, setConfig, data, onImport }) {
  const add = () => setMembers(p => [...p, { id: uid(), name: "", status: "Fuchs", aktiv: true }]);
  const upd = (id, patch) => setMembers(p => p.map(m => m.id === id ? { ...m, ...patch } : m));
  const del = (id) => setMembers(p => p.filter(m => m.id !== id));
  const fileRef = useRef(null);

  const exportJSON = () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = `corps-at-backup-${new Date().toISOString().slice(0, 10)}.json`; a.click();
    URL.revokeObjectURL(url);
  };
  const importJSON = (e) => {
    const file = e.target.files?.[0]; if (!file) return;
    const r = new FileReader();
    r.onload = () => { try { const d = JSON.parse(r.result); if (window.confirm("Aktuelle Daten überschreiben?")) onImport(d); } catch { alert("Datei konnte nicht gelesen werden."); } };
    r.readAsText(file);
  };

  const grouped = MITGLIED_STATUS.map(s => ({ s, list: members.filter(m => m.status === s) })).filter(g => g.list.length);

  return (
    <div className="catp-pad" style={{ padding: "34px 40px", maxWidth: 800 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
        <h1 style={{ fontFamily: "'Playfair Display', serif", fontSize: 26, color: G, margin: 0 }}>👥 Aktivitas</h1>
        <button onClick={add} style={btnP}>+ Mitglied</button>
      </div>
      <p style={{ fontSize: 13, color: "#6B7280", marginTop: 0, marginBottom: 20 }}>Aktivenbestand – Grundlage für Paukplan, Einteilungen &amp; Fuchs-Aufgaben.</p>

      <Box title={`Mitglieder · ${members.length}`}>
        {members.length === 0 ? <Empty t="Noch keine Mitglieder angelegt." /> :
          <div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 150px 80px 24px", gap: 8, fontSize: 10, fontWeight: 700, color: "#9CA3AF", textTransform: "uppercase", marginBottom: 7, padding: "0 2px" }}>
              <span>Name</span><span>Status / Charge</span><span>Aktiv</span><span></span>
            </div>
            {members.map(m => (
              <div key={m.id} style={{ display: "grid", gridTemplateColumns: "1fr 150px 80px 24px", gap: 8, alignItems: "center", marginBottom: 6 }}>
                <input value={m.name} onChange={x => upd(m.id, { name: x.target.value })} style={iFull} placeholder="Name" />
                <select value={m.status} onChange={x => upd(m.id, { status: x.target.value })} style={iFull}>{MITGLIED_STATUS.map(s => <option key={s} value={s}>{s}</option>)}</select>
                <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "#6B7280" }}><input type="checkbox" checked={m.aktiv !== false} onChange={x => upd(m.id, { aktiv: x.target.checked })} style={{ width: 15, height: 15, accentColor: GR }} />aktiv</label>
                <DelBtn onClick={() => del(m.id)} />
              </div>
            ))}
          </div>}
      </Box>

      {grouped.length > 0 && (
        <Box title="Übersicht nach Charge / Status">
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
            {grouped.map(g => (
              <div key={g.s} style={{ flex: "1 1 200px", minWidth: 180 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: G, textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 7 }}>{g.s} · {g.list.length}</div>
                {g.list.map(m => <div key={m.id} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 5 }}><Avatar name={m.name} size={24} /><span style={{ fontSize: 13, color: D }}>{m.name || "—"}</span></div>)}
              </div>
            ))}
          </div>
        </Box>
      )}

      <Box title="Zugang & Konten">
        {auth.enabled ? (
          <div style={{ fontSize: 12.5, color: "#6B7280", lineHeight: 1.7 }}>
            Der Workspace ist durch eine <b>echte Anmeldung</b> geschützt: Jedes Mitglied hat ein eigenes Konto (E-Mail + Passwort), und ohne Konto kommt niemand an die Daten.
            <div style={{ marginTop: 10 }}>
              <b style={{ color: G }}>Neue Mitglieder aufnehmen / Konten verwalten:</b> im Supabase-Dashboard unter <b>Authentication → Users → Add user</b> (E-Mail + Startpasswort vergeben). Ein Mitglied entfernen geht ebenda über <b>Delete user</b>.
            </div>
            <div style={{ marginTop: 10 }}>
              <b style={{ color: G }}>Eigenes Passwort/Namen ändern:</b> unter <b>Mein Bereich → Konto</b>.
            </div>
            <div style={{ marginTop: 10, color: "#9CA3AF" }}>Es gibt bewusst kein gemeinsames „Seiten-Passwort" mehr – das wäre nie wirklich geheim gewesen. Die Anmeldung pro Person ist sicherer.</div>
          </div>
        ) : (
          <div style={{ fontSize: 12.5, color: "#6B7280", lineHeight: 1.7 }}>
            Diese Version läuft <b>ohne eingerichtete Cloud</b>, daher ohne echte Anmeldung – die Daten liegen nur lokal auf diesem Gerät. Sobald in <code>config.js</code> die Supabase-Zugangsdaten eingetragen und das Projekt neu veröffentlicht ist, gilt die echte Anmeldung mit eigenem Konto pro Mitglied.
          </div>
        )}
      </Box>

      <Box title="Datensicherung">
        <div style={{ fontSize: 12, color: "#6B7280", marginBottom: 12, lineHeight: 1.6 }}>Alle Daten liegen in der gemeinsamen Cloud des Workspaces. Lade regelmäßig ein Backup herunter, um auf Nummer sicher zu gehen.</div>
        <div style={{ display: "flex", gap: 8 }}>
          <button onClick={exportJSON} style={btnP}>↓ Backup herunterladen</button>
          <button onClick={() => fileRef.current?.click()} style={btnG}>↑ Backup einspielen</button>
          <input ref={fileRef} type="file" accept="application/json" onChange={importJSON} style={{ display: "none" }} />
        </div>
      </Box>
    </div>
  );
}

/* ════════════════ LOGIN / ANMELDUNG ════════════════ */
function Login({ onLocalLogin }) {
  const cloud = auth.enabled;
  const [email, setEmail] = useState("");
  const [pw, setPw]       = useState("");
  const [name, setName]   = useState("");
  const [err, setErr]     = useState("");
  const [info, setInfo]   = useState("");
  const [busy, setBusy]   = useState(false);
  useEffect(() => {
    const l = document.createElement("link"); l.rel = "stylesheet";
    l.href = "https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,600;1,600&family=Inter:wght@400;500;600&display=swap";
    document.head.appendChild(l);
  }, []);
  const fehlerText = (m) => {
    if (!m) return "Anmeldung fehlgeschlagen.";
    if (/invalid login credentials/i.test(m)) return "E-Mail oder Passwort ist nicht korrekt.";
    if (/email not confirmed/i.test(m)) return "E-Mail-Adresse ist noch nicht bestätigt.";
    return m;
  };
  const submitCloud = async () => {
    setErr(""); setInfo("");
    if (!email.trim() || !pw) { setErr("Bitte E-Mail und Passwort eingeben."); return; }
    setBusy(true);
    const { error } = await auth.signIn(email.trim(), pw);
    setBusy(false);
    if (error) setErr(fehlerText(error));
    // bei Erfolg übernimmt der Anmelde-Listener automatisch
  };
  const submitLocal = () => {
    setErr("");
    if (!name.trim()) { setErr("Bitte gib deinen Namen ein."); return; }
    onLocalLogin({ name: name.trim() });
  };
  const forgot = async () => {
    setErr(""); setInfo("");
    if (!email.trim()) { setErr("Bitte zuerst deine E-Mail oben eintragen."); return; }
    setBusy(true);
    const { error } = await auth.resetPassword(email.trim());
    setBusy(false);
    if (error) setErr(error);
    else setInfo("Falls die Adresse hinterlegt ist, kommt eine E-Mail zum Zurücksetzen (auch im Spam schauen).");
  };
  return (
    <div style={{ minHeight: "100vh", background: G, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "'Inter', sans-serif", padding: 20 }}>
      <div style={{ position: "fixed", top: 0, left: 0, right: 0, height: 5, display: "flex" }}>
        <div style={{ flex: 1, background: GR }} /><div style={{ flex: 1, background: R }} /><div style={{ flex: 1, background: Au }} />
      </div>
      <div style={{ background: "white", borderRadius: 14, padding: "38px 36px", width: "100%", maxWidth: 384, boxShadow: "0 20px 60px rgba(0,0,0,0.35)", textAlign: "center" }}>
        <div style={{ display: "flex", justifyContent: "center", marginBottom: 14 }}><Wappen size={68} hero /></div>
        <h1 style={{ fontFamily: "'Playfair Display', serif", fontSize: 21, color: G, margin: "0 0 4px" }}>Corps Alemannia-Thuringia</h1>
        <div style={{ fontSize: 11, color: "#9CA3AF", textTransform: "uppercase", letterSpacing: "0.12em", marginBottom: 24 }}>Seniorats-Workspace</div>

        {cloud ? (
          <div style={{ textAlign: "left" }}>
            <span style={lbl}>E-Mail</span>
            <input type="email" value={email} onChange={x => { setEmail(x.target.value); setErr(""); }} onKeyDown={x => x.key === "Enter" && submitCloud()} style={{ ...iFull, marginBottom: 14 }} placeholder="dein.name@beispiel.de" autoFocus autoComplete="username" />
            <span style={lbl}>Passwort</span>
            <input type="password" value={pw} onChange={x => { setPw(x.target.value); setErr(""); }} onKeyDown={x => x.key === "Enter" && submitCloud()} style={iFull} placeholder="Passwort" autoComplete="current-password" />
            {err && <div style={{ color: R, fontSize: 12, marginTop: 12 }}>{err}</div>}
            {info && <div style={{ color: GR, fontSize: 12, marginTop: 12 }}>{info}</div>}
            <button onClick={submitCloud} disabled={busy} style={{ ...btnP, width: "100%", marginTop: 20, padding: "11px", opacity: busy ? 0.6 : 1 }}>{busy ? "Bitte warten…" : "Anmelden"}</button>
            <button onClick={forgot} disabled={busy} style={{ background: "none", border: "none", color: "#8a7330", fontSize: 12, cursor: "pointer", marginTop: 12 }}>Passwort vergessen?</button>
            <div style={{ fontSize: 10, color: "#C4C0B5", marginTop: 14, lineHeight: 1.5 }}>Konten werden vom Senior/Subsenior angelegt. Du hast keins? Dann melde dich bei der zuständigen Charge.</div>
          </div>
        ) : (
          <div style={{ textAlign: "left" }}>
            <span style={lbl}>Dein Name / Couleurname</span>
            <input value={name} onChange={x => { setName(x.target.value); setErr(""); }} onKeyDown={x => x.key === "Enter" && submitLocal()} style={iFull} placeholder="z. B. CB Krückenkönig" autoFocus />
            {err && <div style={{ color: R, fontSize: 12, marginTop: 12 }}>{err}</div>}
            <button onClick={submitLocal} style={{ ...btnP, width: "100%", marginTop: 20, padding: "11px" }}>Anmelden</button>
            <div style={{ fontSize: 10, color: "#C4C0B5", marginTop: 16, lineHeight: 1.5 }}>Hinweis: ohne eingerichtete Cloud ist dies nur ein einfacher Namens-Login auf diesem Gerät – keine echte Anmeldung.</div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ════════════════ MEIN BEREICH (privat) ════════════════ */
function MeinBereich({ me, priv, setPriv, editingRef }) {
  const set = (patch) => setPriv(p => ({ ...p, ...patch }));
  const addTask = () => set({ tasks: [...(priv.tasks || []), { id: uid(), text: "", done: false }] });
  const updTask = (id, patch) => set({ tasks: (priv.tasks || []).map(t => t.id === id ? { ...t, ...patch } : t) });
  const delTask = (id) => set({ tasks: (priv.tasks || []).filter(t => t.id !== id) });
  const addDoc  = () => set({ docs: [...(priv.docs || []), { id: uid(), titel: "", url: "" }] });
  const updDoc  = (id, patch) => set({ docs: (priv.docs || []).map(d => d.id === id ? { ...d, ...patch } : d) });
  const delDoc  = (id) => set({ docs: (priv.docs || []).filter(d => d.id !== id) });
  // Konto (nur bei echter Anmeldung)
  const [newName, setNewName] = useState(me?.name || "");
  const [pw1, setPw1] = useState("");
  const [kontoMsg, setKontoMsg] = useState("");
  const saveName = async () => {
    if (!newName.trim()) { setKontoMsg("Bitte einen Namen eingeben."); return; }
    const { error } = await auth.updateName(newName.trim());
    setKontoMsg(error ? ("Fehler: " + error) : "Anzeigename gespeichert – wird nach dem nächsten Anmelden überall angezeigt.");
  };
  const savePw = async () => {
    if (pw1.length < 6) { setKontoMsg("Das neue Passwort muss mindestens 6 Zeichen haben."); return; }
    const { error } = await auth.updatePassword(pw1);
    setKontoMsg(error ? ("Fehler: " + error) : "Passwort geändert.");
    if (!error) setPw1("");
  };
  return (
    <div className="catp-pad" style={{ padding: "34px 40px", maxWidth: 760 }} onMouseEnter={() => { editingRef.current = true; }} onMouseLeave={() => { editingRef.current = false; }}>
      <h1 style={{ fontFamily: "'Playfair Display', serif", fontSize: 26, color: G, margin: 0 }}>🔒 Mein Bereich</h1>
      <p style={{ fontSize: 13, color: "#6B7280", marginTop: 6, marginBottom: 16 }}>Privat für <b>{me?.name}</b> – nur auf deinem Konto/Gerät sichtbar, kein Teil der gemeinsamen Cloud.</p>
      <div style={{ display: "inline-flex", alignItems: "center", gap: 7, background: "#FAF6EC", border: `1px solid ${Au}55`, borderRadius: 8, padding: "8px 13px", marginBottom: 22 }}>
        <span style={{ fontSize: 15 }}>💾</span>
        <span style={{ fontSize: 12, color: "#6B5a2a" }}>Wird automatisch gespeichert – bleibt auch nach dem Schließen erhalten.</span>
      </div>

      {auth.enabled && (
        <Box title="Konto">
          {me?.email && <div style={{ fontSize: 12, color: "#9CA3AF", marginBottom: 14 }}>Angemeldet als <b style={{ color: G }}>{me.email}</b></div>}
          <div className="catp-grid-2col" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
            <div>
              <span style={lbl}>Anzeigename / Couleurname</span>
              <div style={{ display: "flex", gap: 8 }}>
                <input value={newName} onChange={x => { setNewName(x.target.value); setKontoMsg(""); }} style={iFull} placeholder="z. B. CB Krückenkönig" />
                <button onClick={saveName} style={btnP}>Speichern</button>
              </div>
            </div>
            <div>
              <span style={lbl}>Neues Passwort</span>
              <div style={{ display: "flex", gap: 8 }}>
                <input type="password" value={pw1} onChange={x => { setPw1(x.target.value); setKontoMsg(""); }} style={iFull} placeholder="mind. 6 Zeichen" autoComplete="new-password" />
                <button onClick={savePw} style={btnP}>Ändern</button>
              </div>
            </div>
          </div>
          {kontoMsg && <div style={{ fontSize: 12, color: /Fehler/.test(kontoMsg) ? R : GR, marginTop: 12 }}>{kontoMsg}</div>}
        </Box>
      )}

      <Box title="Meine Notizen">
        <textarea value={priv.notes || ""} onChange={x => set({ notes: x.target.value })} style={{ ...iTA, minHeight: 200 }} placeholder="Persönliche Notizen, Gedanken, Vorbereitung …" />
      </Box>
      <Box title="Meine To-dos" right={<AddBtn onClick={addTask} label="+ To-do" />}>
        {(priv.tasks || []).length === 0 ? <Empty t="Keine persönlichen To-dos." /> :
          priv.tasks.map(t => (
            <div key={t.id} style={{ display: "flex", gap: 10, alignItems: "center", marginBottom: 7 }}>
              <input type="checkbox" checked={t.done} onChange={x => updTask(t.id, { done: x.target.checked })} style={{ width: 16, height: 16, accentColor: GR }} />
              <input value={t.text} onChange={x => updTask(t.id, { text: x.target.value })} style={{ ...iFull, textDecoration: t.done ? "line-through" : "none", color: t.done ? "#9CA3AF" : D }} placeholder="Was steht an?" />
              <DelBtn onClick={() => delTask(t.id)} />
            </div>
          ))}
      </Box>
      <Box title="Meine Dokumente & Links (privat)" right={<AddBtn onClick={addDoc} label="+ Link" />}>
        <div style={{ fontSize: 11, color: "#9CA3AF", marginBottom: 10 }}>Persönliche Cloud-Links, Spickzettel, Reden – nur für dich sichtbar.</div>
        {(priv.docs || []).length === 0 ? <Empty t="Noch keine privaten Links." /> :
          (priv.docs).map(d => (
            <div key={d.id} style={{ display: "grid", gridTemplateColumns: "1fr 1.4fr 24px", gap: 8, alignItems: "center", marginBottom: 6 }}>
              <input value={d.titel} onChange={x => updDoc(d.id, { titel: x.target.value })} style={iFull} placeholder="Titel" />
              <input value={d.url} onChange={x => updDoc(d.id, { url: x.target.value })} style={iFull} placeholder="https://…" />
              <DelBtn onClick={() => delDoc(d.id)} />
            </div>
          ))}
        {(priv.docs || []).filter(d => d.url).length > 0 && <div style={{ marginTop: 12, display: "flex", flexWrap: "wrap", gap: 8 }}>{priv.docs.filter(d => d.url).map(d => <a key={d.id} href={d.url} target="_blank" rel="noreferrer" style={{ fontSize: 12, color: "#8a7330", background: "#FAF6EC", border: `1px solid ${Au}55`, borderRadius: 6, padding: "4px 10px", textDecoration: "none" }}>↗ {d.titel || "Link"}</a>)}</div>}
      </Box>
    </div>
  );
}

/* ════════════════ MODAL ════════════════ */
function Modal({ title, children, onClose, wide }) {
  return (
    <div onClick={onClose} style={{ position: "fixed", inset: 0, background: "rgba(27,58,40,0.4)", display: "flex", alignItems: "flex-start", justifyContent: "center", padding: "5vh 20px", zIndex: 50, overflowY: "auto" }}>
      <div onClick={e => e.stopPropagation()} className="catp-modal" style={{ background: "white", borderRadius: 12, width: "100%", maxWidth: wide ? 640 : 480, boxShadow: "0 20px 60px rgba(0,0,0,0.25)" }}>
        <div style={{ padding: "16px 22px", borderBottom: "1px solid #F3F4F6", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h3 style={{ fontFamily: "'Playfair Display', serif", fontSize: 17, color: G, margin: 0 }}>{title}</h3>
          <button onClick={onClose} style={{ background: "none", border: "none", fontSize: 22, color: "#9CA3AF", cursor: "pointer", lineHeight: 1 }}>×</button>
        </div>
        <div style={{ padding: "20px 22px" }}>{children}</div>
      </div>
    </div>
  );
}


