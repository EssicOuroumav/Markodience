import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (...p: string[]) => readFileSync(join(process.cwd(), ...p), "utf8");
/** Blocs encadrés : classes card / card-flat, ou bordure arrondie de carte (rounded-2xl border). */
const framed = (src: string) => (src.match(/className=\{?[`"][^`"]*\b(card|card-flat)\b(?!-)/g) ?? []).length + (src.match(/rounded-2xl border\b/g) ?? []).length;

describe("Accueil : « Cette semaine » au lieu d'une mosaïque", () => {
  const src = read("app", "dashboard", "page.tsx");
  it("au plus 2 blocs encadrés", () => {
    expect(framed(src)).toBeLessThanOrEqual(2);
  });
  it("plus de mosaïque des écrans (le menu suffit)", () => {
    expect(src).not.toContain("MENU_TABS.map");
  });
  it("montre les prochaines publications, les indicateurs en retard et le dernier score d'audit", () => {
    expect(src).toContain("Cette semaine");
    expect(src).toContain("ov.upcoming");
    expect(src).toMatch(/kpiState === "late"/);
    expect(src).toContain("auditScore");
  });
});

describe("Piliers : un tableau modifiable", () => {
  const src = read("components", "PillarsTab.tsx");
  it("au plus 3 blocs encadrés (répartition, tableau, brouillon)", () => {
    expect(framed(src)).toBeLessThanOrEqual(3);
  });
  it("sans les 6 étapes de méthode ni le test des 4 questions", () => {
    expect(src).not.toContain("<Method");
    expect(src).not.toContain("Test des 4 questions");
  });
  it("un tableau avec nom, part, objectif et indicateur, détail en repli, tout reste modifiable", () => {
    expect(src).toContain("<table");
    for (const h of ["Pilier", "Part", "Objectif", "Indicateur"]) expect(src).toContain(`>${h}</th>`);
    expect(src).toMatch(/<details/);
    for (const f of ["name:", "pct:", "objective:", "kpi:", "subthemes:", "examples:", "cta:", "rationale:"]) expect(src).toContain(f);
  });
  it("le tableau défile dans son cadre à 375 px, pas la page", () => {
    expect(src).toMatch(/overflow-x-auto/);
  });
});

describe("Calendrier : une ligne de filtres de statut", () => {
  const src = read("components", "CalendarTab.tsx");
  it("plus de grille de 4 tuiles", () => {
    expect(src).not.toContain("sm:grid-cols-4");
  });
  it("une ligne de filtres cliquables avec les mêmes nombres", () => {
    expect(src).toMatch(/role="group" aria-label="Filtrer par statut"/);
    expect(src).toContain("{counts[s]}");
    expect(src).toMatch(/aria-pressed=\{statusFilter === s\}/);
  });
});
