// Ren logik (ingen server- eller klientkod) för Sjöberg-portalens kapitel: nummer/namn ur filnamn och vilken rad
// en ny uppladdning ska hamna på. Testas i lib/sjoberg-chapter.test.mjs.

// ---------- kapitelnummer och namn från filnamnet ----------
// Nummer tas bara om det står (1) efter kap/kapitel/chapter/ch/avsnitt/del/part, (2) först i namnet ("03 - Intro")
// eller (3) sist, avskilt med blanksteg/understreck/# ("Intro 03", "Bok - 03"). Siffror som sitter i en titelbit
// ("BT2", "BT-1", "Mixdown2") är inte kapitelnummer. Utan nummer: förslaget `next`, och hela filnamnet blir namn.
const KEY = /(?<![\p{L}\p{N}])(?:kap(?:itel)?|chapter|ch|avsnitt|del|part)(?![\p{L}])[\s._#-]*(\d{1,4})/iu;
const LEAD = /^\s*(\d{1,4})(?=[\s._#-]|$)/;
const TRAIL = /(?:^|[\s_#]|\s[-–]\s*)(\d{1,4})$/;
export function parseChapter(filename: string, next: number): { number: number; name: string; found: boolean } {
  const stem = filename.replace(/\.[^.]+$/, "").trim();
  let hit: { n: number; at: number; len: number } | null = null;
  const k = KEY.exec(stem);
  if (k) hit = { n: Number(k[1]), at: k.index, len: k[0].length };
  else {
    const l = LEAD.exec(stem);
    if (l) hit = { n: Number(l[1]), at: l.index, len: l[0].length };
    else {
      const t = TRAIL.exec(stem);
      if (t) { const at = t.index + t[0].length - t[1].length; hit = { n: Number(t[1]), at, len: t[1].length }; }
    }
  }
  const clean = (s: string) => s.replace(/[_#]+/g, " ").replace(/\s*[-–.]\s*$/g, "").replace(/^\s*[-–.]\s*/g, "").replace(/\s+/g, " ").trim();
  const number = hit ? hit.n : next;
  const name = clean(hit ? stem.slice(0, hit.at) + " " + stem.slice(hit.at + hit.len) : stem);
  return { number, name: (name || `Kapitel ${number}`).slice(0, 200), found: !!hit };
}

// ---------- vilken rad får en ny fil med kapitelnummer N? ----------
export type SlotRow = { id: string; number: number; status: string; created_at: string };
export type SlotPlan =
  | { action: "insert" }
  | { action: "replace"; row: SlotRow }
  | { action: "conflict"; reason: "approved" | "processing" };
// Underkänt (eller felat) kapitel med samma nummer ersätts. Ett godkänt kapitel ersätts aldrig tyst: konflikt.
export function planSlot(rows: SlotRow[], number: number): SlotPlan {
  const same = rows.filter(r => r.number === number);
  if (same.some(r => r.status === "approved")) return { action: "conflict", reason: "approved" };
  if (same.some(r => r.status === "processing" || r.status === "uploaded")) return { action: "conflict", reason: "processing" };
  const old = same.filter(r => r.status === "rejected" || r.status === "failed").sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
  return old ? { action: "replace", row: old } : { action: "insert" };
}
export const conflictText = (reason: "approved" | "processing", number: number) => reason === "approved"
  ? `Kapitel ${number} är redan godkänt. Ändra kapitelnumret, eller ta bort det godkända kapitlet först om du vill ersätta det.`
  : `Kapitel ${number} bearbetas just nu. Vänta tills det är klart, eller välj ett annat kapitelnummer.`;

// Rad som ersätter en underkänd: nytt innehåll, ny status, nollställd mätning. Samma id, så det blir kvar en rad.
export const resetPatch = (f: { name: string; original_filename: string; source: string; link_id: string | null }, now = new Date().toISOString()) => ({
  name: f.name, original_filename: f.original_filename, source: f.source, link_id: f.link_id, status: "processing",
  checks: null, error: null, backend_upload: null, backend_job: null, storage_path: null, duration_s: null, created_at: now, updated_at: now,
});

// ---------- Mät om ----------
export type RemeasureCheck = { pass: boolean };
export function remeasureStatus(checks: RemeasureCheck[] | null): "approved" | "rejected" {
  return !!checks && checks.length >= 3 && checks.every(c => c.pass) ? "approved" : "rejected";
}
