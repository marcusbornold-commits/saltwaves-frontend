// Kör: node --test lib/sjoberg-chapter.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { parseChapter, planSlot, resetPatch, remeasureStatus, conflictText } from "./sjoberg-chapter.ts";

const P = (f, next = 5) => { const r = parseChapter(f, next); return [r.number, r.name, r.found]; };
test("parseChapter: BT2-mönstret", () => {
  assert.deepEqual(P("BT2 Mixdown copy.wav"), [5, "BT2 Mixdown copy", false]);
  assert.deepEqual(P("BT2 Mixdown 1.wav"), [1, "BT2 Mixdown", true]);
  assert.deepEqual(P("BT-1.wav"), [5, "BT-1", false]);
  assert.deepEqual(P("BT2 Mixdown copy.wav", 2), [2, "BT2 Mixdown copy", false]);
});
test("parseChapter: vanliga filnamn", () => {
  assert.deepEqual(P("Kapitel 03.wav", 9), [3, "Kapitel 3", true]);
  assert.equal(parseChapter("Kapitel 03.wav", 9).number, 3);
  assert.equal(parseChapter("kap7_Intro.wav", 9).number, 7);
  assert.equal(parseChapter("kap7_Intro.wav", 9).name, "Intro");
  assert.deepEqual(P("004.wav"), [4, "Kapitel 4", true]);
  assert.deepEqual(P("03 - Intro.wav"), [3, "Intro", true]);
  assert.deepEqual(P("Intro - 12.wav"), [12, "Intro", true]);
  assert.deepEqual(P("Chapter-05 Del A.wav"), [5, "Del A", true]);
  assert.deepEqual(P("Church.wav"), [5, "Church", false]);
  assert.deepEqual(P("Mixdown2.wav"), [5, "Mixdown2", false]);
  assert.deepEqual(P("Bok 2 Intro.wav"), [5, "Bok 2 Intro", false]);
});
const R = (id, number, status, t) => ({ id, number, status, created_at: t });
test("planSlot: tre underkända ger en rad (ersätter den senaste)", () => {
  let rows = [];
  for (const [i, id] of ["a", "b", "c"].entries()) {
    const plan = planSlot(rows, 1);
    if (i === 0) { assert.equal(plan.action, "insert"); rows.push(R(id, 1, "rejected", "2026-12-02T15:22")); }
    else { assert.equal(plan.action, "replace"); assert.equal(plan.row.id, "a"); }
  }
  // god fil ersätter samma rad -> exakt en rad med nummer 1
  const plan = planSlot(rows, 1); assert.equal(plan.action, "replace");
  const next = rows.map(r => r.id === plan.row.id ? { ...r, ...resetPatch({ name: "x", original_filename: "x.wav", source: "sjoberg", link_id: null }, "2026-12-02T15:53"), status: "approved" } : r);
  assert.equal(next.filter(r => r.number === 1).length, 1);
  assert.equal(next[0].status, "approved");
});
test("planSlot: godkänt ersätts aldrig tyst, pågående blockerar, annat nummer är fritt", () => {
  const rows = [R("a", 2, "approved", "t1"), R("b", 3, "processing", "t2"), R("c", 4, "failed", "t3"), R("d", 4, "rejected", "t4")];
  assert.deepEqual(planSlot(rows, 2), { action: "conflict", reason: "approved" });
  assert.deepEqual(planSlot(rows, 3), { action: "conflict", reason: "processing" });
  assert.equal(planSlot(rows, 4).row.id, "d");
  assert.equal(planSlot(rows, 9).action, "insert");
  assert.match(conflictText("approved", 2), /redan godkänt/);
});
test("planSlot: legacy-dubbletter rörs inte utom den senaste", () => {
  const rows = [R("c371", 1, "rejected", "2026-12-02T15:22"), R("f53e", 1, "rejected", "2026-12-02T15:36"), R("b251", 1, "rejected", "2026-12-02T15:43")];
  assert.equal(planSlot(rows, 1).row.id, "b251");
});
test("resetPatch nollställer mätning och fil", () => {
  const p = resetPatch({ name: "n", original_filename: "f.wav", source: "sjoberg", link_id: null }, "T");
  assert.equal(p.status, "processing"); assert.equal(p.checks, null); assert.equal(p.storage_path, null); assert.equal(p.backend_job, null);
});
test("remeasureStatus: godkänd bara om alla punkter klarar", () => {
  assert.equal(remeasureStatus([{ pass: true }, { pass: true }, { pass: true }, { pass: true }]), "approved");
  assert.equal(remeasureStatus([{ pass: true }, { pass: true }, { pass: false }, { pass: true }]), "rejected");
  assert.equal(remeasureStatus(null), "rejected");
});
