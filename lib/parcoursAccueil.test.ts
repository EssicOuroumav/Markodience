import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { startPath } from "./startPath";

const read = (f: string) => readFileSync(join(process.cwd(), f), "utf8");
const none = () => false;

describe("parcours « Par où commencer » de l'accueil", () => {
  it("8 étapes dans l'ordre du métier, chacune avec son utilité et son écran", () => {
    const p = startPath({ brandId: "b1", presented: false, done: {}, locked: none });
    expect(p.steps.map((s) => s.title)).toEqual(["Présenter la marque", "Ma marque", "Cibles", "Audit de l'existant", "Piliers de contenu", "Ligne éditoriale", "Calendrier", "Performance"]);
    expect(p.steps.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(p.steps.map((s) => s.href)).toEqual(["/dashboard/brands/b1", "/dashboard/identity", "/dashboard/brand#cibles", "/dashboard/audit", "/dashboard/pillars", "/dashboard/editorial", "/dashboard/posts", "/dashboard/kpi"]);
    for (const s of p.steps) expect(s.why.length).toBeGreaterThan(10);
  });

  it("marque vide : étape 1 sur 8, avancement 0 %", () => {
    const p = startPath({ brandId: "b1", presented: false, done: {}, locked: none });
    expect(p.next?.n).toBe(1);
    expect(p.doneCount).toBe(0);
    expect(p.percent).toBe(0);
    expect(p.complete).toBe(false);
  });

  it("l'étape suivante est la première non faite, et l'avancement suit", () => {
    const p = startPath({ brandId: "b1", presented: true, done: { identity: true, audit: true }, locked: none });
    expect(p.steps.map((s) => s.done)).toEqual([true, true, false, true, false, false, false, false]);
    expect(p.next?.title).toBe("Cibles");
    expect(p.doneCount).toBe(3);
    expect(p.percent).toBe(38);
  });

  it("une étape réservée à un palier supérieur n'est jamais proposée", () => {
    const p = startPath({ brandId: "b1", presented: true, done: { identity: true, personas: true }, locked: (slug) => slug === "audit" });
    expect(p.steps[3].locked).toBe(true);
    expect(p.next?.title).toBe("Piliers de contenu");
  });

  it("tout fait : parcours terminé, 100 %, aucune étape suivante", () => {
    const done = { identity: true, personas: true, audit: true, pillars: true, editorial: true, posts: true, kpi: true };
    const p = startPath({ brandId: "b1", presented: true, done, locked: none });
    expect(p.complete).toBe(true);
    expect(p.next).toBeNull();
    expect(p.percent).toBe(100);
  });

  it("l'accueil affiche le bloc, un seul bouton, le repli final, et le cercle « Avancement »", () => {
    const page = read("app/dashboard/page.tsx");
    const block = read("components/StartPath.tsx");
    expect(page).toContain("<StartPath");
    expect(block).toContain("Par où commencer");
    expect(block).toMatch(/Étape \{[^}]+\} sur \{?8|Étape \{[^}]+\} sur \{[^}]+\}/);
    expect(block).toContain("Commencer ici");
    expect(block.match(/Commencer ici/g)?.length).toBe(1);
    expect(block).toContain("Parcours terminé");
    expect(block).toMatch(/<details/);
    expect(block).toMatch(/Réservé aux paliers payants/);
    expect(page).toContain("Avancement");
    expect(page).not.toMatch(/next\.label/);
    expect(page).toContain("Construire le plan");
    expect(page).toContain("Fiche");
    expect(page).toContain("Cette semaine");
    expect(page).toContain("Prochaines publications");
  });
});
