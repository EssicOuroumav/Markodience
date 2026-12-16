import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { EMPTY_KPI } from "./kpi";
import { buildKpiPdf } from "./kpiPdf";
import { kpiReportContent } from "./kpiReportContent";

const def = (id: string, name: string, o: Partial<{ unit: string; baseline: number | null; target: number | null; alert_threshold: number | null; direction: "hausse" | "baisse"; metric: string | null }> = {}) =>
  ({ id, name, unit: "", baseline: null, target: null, alert_threshold: null, direction: "hausse" as const, metric: null, ...o });

const defs = [
  def("p", "Portée", { baseline: 1000, target: 5000, alert_threshold: 1500, metric: "reach" }),
  def("e", "Engagement", { metric: "engagement" }),
  def("d", "Dons reçus", { unit: "FCFA", target: 100000 }),
];
const values = [
  { definition_id: "p", month: "2027-01-01", value: 2000 }, { definition_id: "p", month: "2027-02-01", value: 1200 },
  { definition_id: "e", month: "2027-02-01", value: 80 },
];
const actions = [
  { definition_id: "p", title: "Relancer les lives", owner: "Awa", due_date: "2027-03-10", status: "a_faire" },
  { definition_id: null, title: "Ancienne action", owner: "", due_date: null, status: "fait" },
  { definition_id: "p", title: "Cause trouvée : publications trop tardives", owner: "", due_date: null, status: "fait" },
];

const pdfText = (doc: ReturnType<typeof buildKpiPdf>) => {
  const raw = doc.output();
  return [...raw.matchAll(/\((.*?)\) Tj/g)].map((m) => m[1]).join(" | ");
};

describe("PDF complet pour le client", () => {
  it("chaque indicateur : valeur, évolution, objectif, progression, alerte", () => {
    const c = kpiReportContent(defs, values, actions, "2027-02-01");
    expect(c.rows[0]).toEqual({ name: "Portée", value: "1 200", evolution: "-40 %", target: "5 000", progress: "5 %", alert: true });
    expect(c.rows[1]).toMatchObject({ name: "Engagement", value: "80", evolution: "nouveau", target: "—", progress: "—", alert: false });
    expect(c.rows[2]).toMatchObject({ name: "Dons reçus (FCFA)", value: "—", evolution: "—" });
  });

  it("seules les actions non terminées, avec responsable et échéance", () => {
    const c = kpiReportContent(defs, values, actions, "2027-02-01");
    expect(c.actions).toEqual([{ title: "Relancer les lives", owner: "Awa", due: "10/03/2027" }]);
  });

  it("le PDF montre tout cela, sans section vide quand il n'y a ni objectif ni action", () => {
    const c = kpiReportContent(defs, values, actions, "2027-02-01");
    const full = pdfText(buildKpiPdf({ brandName: "Civ'Art", month: "2027-02-01", data: { ...EMPTY_KPI, best_content: "Vidéo", notes: "RAS" }, content: c, exportDate: "2027-03-01" }));
    for (const t of ["Évolution", "Objectif", "Progression", "-40 %", "Alerte", "Actions correctives en cours", "Relancer les lives", "Awa", "Meilleur contenu du mois"]) expect(full).toContain(t);
    const bare = kpiReportContent([def("e", "Engagement")], [], [], "2027-02-01");
    const plain = pdfText(buildKpiPdf({ brandName: "M", month: "2027-02-01", data: EMPTY_KPI, content: bare, exportDate: "2027-03-01" }));
    expect(plain).not.toContain("Actions correctives en cours");
    expect(plain).not.toContain("Objectif");
  });

  it("l'historique et l'export multi-clients utilisent ce même contenu", () => {
    for (const f of ["components/KpiTab.tsx", "lib/multiExport.ts"]) {
      expect(readFileSync(join(process.cwd(), f), "utf8")).toMatch(/loadKpiReportContent\(/);
    }
  });
});
