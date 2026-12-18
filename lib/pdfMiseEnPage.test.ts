import { describe, expect, it } from "vitest";
import { EMPTY_KPI } from "./kpi";
import { buildKpiPdf, compactTable } from "./kpiPdf";
import { kpiReportContent } from "./kpiReportContent";

const M = "2026-11-01";
const def = (id: string, name: string, unit: string, o: Partial<{ baseline: number | null; target: number | null; alert_threshold: number | null }> = {}) =>
  ({ id, name, unit, baseline: null, target: null, alert_threshold: null, direction: "hausse" as const, ...o });
// 11 indicateurs comme Civ'Art : noms longs, unités, objectifs et seuils.
const defs = [
  def("a", "Abonnés Facebook", "abonnés", { baseline: 145, target: 1000, alert_threshold: 150 }),
  def("b", "Abonnés Instagram", "abonnés", { baseline: 78, target: 300, alert_threshold: 50 }),
  def("c", "Abonnés TikTok", "abonnés", { baseline: 115, target: 2000, alert_threshold: 120 }),
  def("d", "Contacts WhatsApp Business", "contacts", { baseline: 20, target: 120, alert_threshold: 10 }),
  def("e", "Publications faites, tous comptes", "publications", { baseline: 0, target: 36 }),
  def("f", "Demandes AUDIT par semaine", "demandes", { baseline: 0, target: 5, alert_threshold: 1 }),
  def("g", "Vues Facebook", "vues"),
  def("h", "Portée", ""),
  def("i", "Engagement", ""),
  def("j", "Nouveaux abonnés", "", { baseline: 0, target: 100 }),
  def("k", "Taux de réponse aux messages", "%", { baseline: 50, target: 90 }),
  def("l", "Abonnés LinkedIn", "abonnés", { target: 50 }), // sans valeur ce mois : « Sans donnée »
];
const values = [["a", 140], ["b", 108], ["c", 160], ["d", 50], ["e", 28], ["f", 2], ["g", 900], ["h", 3200], ["i", 410], ["j", 120], ["k", 60]].map(([id, v]) => ({ definition_id: id as string, month: M, value: v as number }));
const build = () => buildKpiPdf({ brandName: "Civ'Art", month: M, data: { ...EMPTY_KPI, posts_done: 28, posts_planned: 36, best_content: "Vidéo des coulisses de l'atelier, publiée le 12 novembre.", notes: "Mois de lancement : chiffres de départ, objectifs fixés pour décembre." }, content: kpiReportContent(defs, values, [], M), exportDate: "2026-12-18" });
const items = (doc: ReturnType<typeof build>) => [...doc.output().matchAll(/\((.*?)\) Tj/g)].map((m) => m[1]);

describe("PDF KPI : mise en page", () => {
  it("chaque état tient sur une ligne dans la colonne État", () => {
    const t = items(build());
    for (const s of ["En bonne voie", "Objectif atteint", "Sans objectif", "En retard", "Alerte", "Sans donnée"]) expect(t).toContain(s);
    expect(t).not.toContain("En bonne");
    expect(t).not.toContain("voie");
  });

  it("12 indicateurs (dont un sans donnée), meilleur contenu et observations : une seule page", () => {
    expect(build().getNumberOfPages()).toBe(1);
  });

  it("tableau sans objectif ni seuil : mise en page inchangée (police 10, largeurs automatiques)", () => {
    const bare = kpiReportContent([def("h", "Portée", ""), def("i", "Engagement", "")], [{ definition_id: "h", month: M, value: 3200 }], [], M);
    expect(compactTable(bare)).toBe(false);
    const raw = buildKpiPdf({ brandName: "M", month: M, data: EMPTY_KPI, content: bare, exportDate: "2026-12-18" }).output();
    expect(raw).not.toMatch(/ 9\.5 Tf/);
    expect(compactTable(kpiReportContent(defs, values, [], M))).toBe(true);
    expect(build().output()).toMatch(/ 9\.5 Tf/);
  });
});
