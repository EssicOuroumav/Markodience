import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { clampPct, weekFromDate } from "./manualEntry";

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
