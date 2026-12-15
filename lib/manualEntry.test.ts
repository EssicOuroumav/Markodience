import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { clampPct, createPillar, createWeek, weekFromDate, type Db } from "./manualEntry";

const lire = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

describe("clampPct : part d'un pilier", () => {
  it("garde une valeur valide telle quelle, sans message", () => {
    expect(clampPct(25)).toEqual({ value: 25, message: null });
    expect(clampPct("40")).toEqual({ value: 40, message: null });
  });
  it("ramène 120 à 100 avec un message", () => {
    const r = clampPct(120);
    expect(r.value).toBe(100);
    expect(r.message).toMatch(/100/);
  });
  it("ramène une valeur négative à 0 avec un message", () => {
    const r = clampPct(-5);
    expect(r.value).toBe(0);
    expect(r.message).toBeTruthy();
  });
  it("arrondit à l'entier et traite un champ vide comme 0", () => {
    expect(clampPct(12.6).value).toBe(13);
    expect(clampPct("").value).toBe(0);
  });
});

describe("weekFromDate : ajouter une semaine à la main", () => {
  const debut = "2026-12-07"; // lundi
  it("la première semaine de la période est la semaine 1", () => {
    expect(weekFromDate(debut, "2026-12-07", [])).toEqual({ ok: true, week: 1 });
  });
  it("une date de la 3e semaine donne la semaine 3", () => {
    expect(weekFromDate(debut, "2026-12-21", [1, 2])).toEqual({ ok: true, week: 3 });
    expect(weekFromDate(debut, "2026-12-27", [1, 2])).toEqual({ ok: true, week: 3 });
  });
  it("refuse une date vide avec un message", () => {
    const r = weekFromDate(debut, "", []);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error).toMatch(/date de début/i);
  });
  it("refuse une date mal formée", () => {
    expect(weekFromDate(debut, "demain", []).ok).toBe(false);
  });
  it("refuse une semaine qui commence avant la période", () => {
    const r = weekFromDate(debut, "2026-11-30", []);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error).toMatch(/avant/);
  });
  it("refuse une semaine déjà présente", () => {
    const r = weekFromDate(debut, "2026-12-09", [1]);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error).toMatch(/existe déjà/);
  });
});

describe("plus de blocage sans IA", () => {
  it("Piliers de contenu s'ouvre sans identité", () => {
    expect(lire("components/PillarsTab.tsx")).not.toMatch(/if \(!hasIdentity\)/);
  });
  it("Ligne éditoriale s'ouvre sans pilier", () => {
    expect(lire("components/EditorialTab.tsx")).not.toMatch(/if \(!hasPillars\)/);
  });
  it("une publication propose « Aucun pilier »", () => {
    expect(lire("components/editorial/LineView.tsx")).toContain("Aucun pilier");
  });
  it("on peut ajouter une semaine à la main", () => {
    expect(lire("components/EditorialTab.tsx")).toContain("Ajouter une semaine");
  });
});

/** Faux client de base : garde les lignes en mémoire, comme la vraie table (écriture puis relecture). */
function fakeDb(opts: { failTables?: string[]; failUpdate?: boolean } = {}) {
  const tables: Record<string, Record<string, unknown>[]> = { content_pillars: [], editorial_entries: [], editorial_lines: [{ id: "L1", period_end: "2027-01-03" }] };
  const db = {
    from(t: string) {
      return {
        insert(row: Record<string, unknown>) {
          return {
            select() {
              return {
                async single() {
                  if (opts.failTables?.includes(t)) return { data: null, error: { code: "42501" } };
                  const saved = { id: `${t}-${tables[t].length + 1}`, ...row };
                  tables[t].push(saved);
                  return { data: saved, error: null };
                },
              };
            },
          };
        },
        update(patch: Record<string, unknown>) {
          return {
            async eq(_c: string, id: string) {
              if (opts.failUpdate) return { error: { code: "XX" } };
              const r = tables[t].find((x) => x.id === id);
              if (r) Object.assign(r, patch);
              return { error: null };
            },
          };
        },
      };
    },
  } as unknown as Db;
  return { db, tables };
}

describe("createPillar : un pilier ajouté à la main", () => {
  it("l'enregistre avec son nom et sa part, et il est toujours là à la relecture", async () => {
    const { db, tables } = fakeDb();
    const r = await createPillar(db, "B1", "Coulisses", 20);
    expect(r.ok).toBe(true);
    expect(tables.content_pillars).toHaveLength(1);
    expect(tables.content_pillars[0]).toMatchObject({ brand_profile_id: "B1", name: "Coulisses", pct: 20 });
  });
  it("ramène une part de 120 à 100 et le dit", async () => {
    const { db, tables } = fakeDb();
    const r = await createPillar(db, "B1", "Avant/Après", 120);
    expect(tables.content_pillars[0]).toMatchObject({ pct: 100 });
    expect(r.ok && r.message).toMatch(/100/);
  });
  it("signale un refus de la base (palier gratuit) sans rien enregistrer", async () => {
    const { db, tables } = fakeDb({ failTables: ["content_pillars"] });
    const r = await createPillar(db, "B1", "X", 10);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error).toMatch(/palier payant/);
    expect(tables.content_pillars).toHaveLength(0);
  });
});

describe("createWeek : une semaine ajoutée à la main", () => {
  const line = { id: "L1", period_start: "2026-12-07", period_end: "2027-01-03" };
  it("enregistre 4 semaines de suite avec leur numéro, et prolonge la période si besoin", async () => {
    const { db, tables } = fakeDb();
    const dates = ["2026-12-07", "2026-12-14", "2026-12-21", "2026-12-28"];
    const existing: number[] = [];
    for (const d of dates) {
      const r = await createWeek(db, line, existing, d, "Thème " + d);
      expect(r.ok).toBe(true);
      if (r.ok) existing.push(r.entry.week_number as number);
    }
    expect(tables.editorial_entries.map((e) => e.week_number)).toEqual([1, 2, 3, 4]);
    expect(tables.editorial_entries[0]).toMatchObject({ editorial_line_id: "L1", theme: "Thème 2026-12-07", status: "a_venir" });
  });
  it("prolonge la fin de période quand la semaine la dépasse", async () => {
    const { db, tables } = fakeDb();
    const r = await createWeek(db, line, [1, 2, 3, 4], "2027-01-04", "");
    expect(r.ok && r.newPeriodEnd).toBe("2027-01-10");
    expect(tables.editorial_lines[0]).toMatchObject({ period_end: "2027-01-10" });
    expect(tables.editorial_entries[0]).toMatchObject({ theme: "Semaine 5" });
  });
  it("dit quand une date en milieu de semaine est ramenée au début de sa semaine", async () => {
    const { db } = fakeDb();
    const r = await createWeek(db, line, [], "2026-12-16", "");
    expect(r.ok && r.note).toMatch(/2026-12-14/);
  });
  it("refuse une semaine sans date, sans rien enregistrer", async () => {
    const { db, tables } = fakeDb();
    const r = await createWeek(db, line, [], "", "x");
    expect(r.ok).toBe(false);
    expect(tables.editorial_entries).toHaveLength(0);
  });
  it("garde la semaine mais prévient quand la période ne peut pas être prolongée", async () => {
    const { db } = fakeDb({ failUpdate: true });
    const r = await createWeek(db, line, [1, 2, 3, 4], "2027-01-04", "");
    expect(r.ok && r.warning).toMatch(/période/);
  });
});
