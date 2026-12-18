import { describe, expect, it } from "vitest";
import { EMPTY_KPI } from "./kpi";
import { buildKpiPdf } from "./kpiPdf";
import { kpiReportContent } from "./kpiReportContent";

const def = (id: string, name: string, o: Partial<{ baseline: number | null; target: number | null; alert_threshold: number | null }> = {}) =>
  ({ id, name, unit: "", baseline: null, target: null, alert_threshold: null, direction: "hausse" as const, ...o });
const text = (doc: ReturnType<typeof buildKpiPdf>) => [...doc.output().matchAll(/\((.*?)\) Tj/g)].map((m) => m[1]).join(" | ");
const M = "2026-11-01";

const defs = [
  def("ig", "Instagram", { baseline: 78, target: 300, alert_threshold: 50 }), // 108 : 14 % → En retard
  def("pub", "Publications", { baseline: 0, target: 36 }), // 28 : 78 % → En bonne voie
  def("fb", "Facebook", { baseline: 145, target: 1000, alert_threshold: 150 }), // 140 : sous le seuil → Alerte
  def("ok", "Audit", { baseline: 0, target: 5 }), // 6 → Objectif atteint
  def("vues", "Vues Facebook"), // valeur sans objectif → Sans objectif
  def("vide", "TikTok", { target: 100 }), // pas de valeur → Sans donnée
];
const values = [["ig", 108], ["pub", 28], ["fb", 140], ["ok", 6], ["vues", 900]].map(([id, v]) => ({ definition_id: id as string, month: M, value: v as number }));

describe("PDF KPI : même état que la page, publications prévues", () => {
  it("chaque indicateur porte l'état affiché sur la page", () => {
    const c = kpiReportContent(defs, values, [], M);
    expect(c.rows.map((r) => r.state)).toEqual(["En retard", "En bonne voie", "Alerte", "Objectif atteint", "Sans objectif", "Sans donnée"]);
  });

  it("la colonne État du PDF les affiche tous", () => {
    const t = text(buildKpiPdf({ brandName: "Civ'Art", month: M, data: { ...EMPTY_KPI, posts_done: 28, posts_planned: 36 }, content: kpiReportContent(defs, values, [], M), exportDate: "2026-12-18" }));
    expect(t).toContain("État");
    for (const s of ["En retard", "En bonne voie", "Alerte", "Objectif atteint", "Sans objectif", "Sans donnée"]) expect(t).toContain(s);
  });

  it("colonne État dès qu'un indicateur a un objectif, même sans seuil", () => {
    const only = [def("pub", "Publications", { baseline: 0, target: 36 })];
    const t = text(buildKpiPdf({ brandName: "M", month: M, data: EMPTY_KPI, content: kpiReportContent(only, [{ definition_id: "pub", month: M, value: 28 }], [], M), exportDate: "2026-12-18" }));
    expect(t).toContain("État");
    expect(t).toContain("En bonne voie");
  });

  it("publications réalisées / prévues sous le tableau", () => {
    const t = text(buildKpiPdf({ brandName: "M", month: M, data: { ...EMPTY_KPI, posts_done: 28, posts_planned: 36 }, content: kpiReportContent(defs, values, [], M), exportDate: "2026-12-18" }));
    expect(t).toContain("Publications réalisées / prévues : 28 / 36");
  });

  it("ancien tableau (sans indicateurs) inchangé", () => {
    const t = text(buildKpiPdf({ brandName: "M", month: M, data: { ...EMPTY_KPI, posts_done: 3, posts_planned: 4 }, exportDate: "2026-12-18" }));
    expect(t).toContain("Publications réalisées / planifiées | 3 / 4");
    expect(t).not.toContain("Publications réalisées / prévues");
  });

  it("colonne État aussi avec un seuil sans objectif", () => {
    const only = [def("s", "Demandes", { alert_threshold: 1 })];
    const t = text(buildKpiPdf({ brandName: "M", month: M, data: EMPTY_KPI, content: kpiReportContent(only, [{ definition_id: "s", month: M, value: 0 }], [], M), exportDate: "2026-12-18" }));
    expect(t).toContain("État");
    expect(t).toContain("Alerte");
  });

  it("tableau qui remplit la page : la ligne des publications passe sur une nouvelle page, sans toucher le pied de page", () => {
    const many = Array.from({ length: 22 }, (_, i) => def(`d${i}`, `Indicateur ${i + 1}`, { baseline: 0, target: 10 })) // 22 lignes : le tableau finit juste au-dessus de la marge basse;
    const doc = buildKpiPdf({ brandName: "M", month: M, data: { ...EMPTY_KPI, posts_done: 1, posts_planned: 2 }, content: kpiReportContent(many, [], [], M), exportDate: "2026-12-18" });
    const pageH = doc.internal.pageSize.getHeight();
    const raw = doc.output();
    const m = [...raw.matchAll(/([\d.]+) ([\d.]+) Td\s*\(Publications réalisées \/ prévues : 1 \/ 2\) Tj/g)];
    expect(m).toHaveLength(1);
    const yFromBottomPt = Number(m[0][2]);
    expect(yFromBottomPt / 2.83465).toBeGreaterThan(25); // au-dessus de la marge basse (mm)
    expect(pageH).toBeGreaterThan(0);
  });
});
