import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { extendLine, weeksForMonths } from "./lineExtend";

const line = { id: "L1", period_start: "2026-12-28", period_end: "2027-04-25" };
const entries = Array.from({ length: 17 }, (_, i) => ({ week_number: i + 1, format: i === 16 ? "Carrousel" : "Image", frequency: "3 par semaine", suggested_time: "18 h", content_type: "Éducatif" }));

function fakeDb(o: { insertError?: boolean; updateError?: boolean } = {}) {
  const calls: { table: string; op: string; payload: unknown }[] = [];
  return {
    calls,
    db: { from: (table: string) => ({
      insert: (rows: unknown[]) => {
        calls.push({ table, op: "insert", payload: rows });
        return { select: async () => (o.insertError ? { data: null, error: { code: "42501" } } : { data: (rows as { week_number: number }[]).map((r, i) => ({ id: `n${i}`, ...r })), error: null }) };
      },
      update: (row: unknown) => ({ eq: async () => { calls.push({ table, op: "update", payload: row }); return { error: o.updateError ? { message: "x" } : null }; } }),
    }) },
  };
}

describe("prolonger la ligne éditoriale", () => {
  it("durée en semaines : 1 mois = 4, 4 mois = 17, 6 mois = 26", () => {
    expect([1, 4, 6].map(weeksForMonths)).toEqual([4, 17, 26]);
  });

  it("4 mois : 17 semaines à la suite, thème vide, format, fréquence et horaire de la dernière semaine, fin de période avancée", async () => {
    const f = fakeDb();
    const r = await extendLine(f.db as never, line, entries, 4);
    if (!r.ok) throw new Error(r.error);
    const rows = f.calls[0].payload as Record<string, unknown>[];
    expect(rows).toHaveLength(17);
    expect(rows[0]).toEqual({ editorial_line_id: "L1", week_number: 18, position: 18, theme: "", content_type: "Éducatif", format: "Carrousel", frequency: "3 par semaine", suggested_time: "18 h", status: "a_venir" });
    expect(rows.at(-1)?.week_number).toBe(34);
    expect(f.calls[1]).toEqual({ table: "editorial_lines", op: "update", payload: { period_end: "2027-08-22" } });
    expect(r.entries).toHaveLength(17);
    expect(r.periodEnd).toBe("2027-08-22");
  });

  it("aucune publication n'est créée, rien d'existant n'est modifié", async () => {
    const f = fakeDb();
    await extendLine(f.db as never, line, entries, 1);
    expect(f.calls.map((c) => `${c.table}.${c.op}`)).toEqual(["editorial_entries.insert", "editorial_lines.update"]);
  });

  it("ligne sans semaine : refusé avec explication", async () => {
    expect(await extendLine(fakeDb().db as never, line, [], 2)).toEqual({ ok: false, error: expect.stringMatching(/Ajoutez d'abord une semaine/) });
  });

  it("palier gratuit ou panne : un message, rien n'est créé (une seule écriture groupée)", async () => {
    const f = fakeDb({ insertError: true });
    expect(await extendLine(f.db as never, line, entries, 2)).toEqual({ ok: false, error: expect.stringMatching(/palier payant/) });
    expect(f.calls.filter((c) => c.op === "update")).toEqual([]);
  });

  it("fin de période non avancée : les semaines sont gardées et on le dit", async () => {
    const r = await extendLine(fakeDb({ updateError: true }).db as never, line, entries, 1);
    expect(r).toMatchObject({ ok: true, warning: expect.stringMatching(/fin de la période/) });
  });

  it("l'écran propose la durée, le réseau affiché ou tous les réseaux", () => {
    const src = readFileSync(join(process.cwd(), "components/EditorialTab.tsx"), "utf8");
    expect(src).toContain("Prolonger");
    expect(src).toContain("Tous les réseaux");
    expect(src).toMatch(/extendLine\(/);
  });
});
