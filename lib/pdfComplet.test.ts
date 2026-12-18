import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { EMPTY_KPI } from "./kpi";
import * as pdf from "./kpiPdf";
import { buildKpiPdf } from "./kpiPdf";
import { buildClientsZip } from "./multiExport";
import { kpiReportContent, loadKpiReportContent } from "./kpiReportContent";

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
    expect(c.rows[0]).toEqual({ name: "Portée", value: "1 200", evolution: "-40 %", target: "5 000", progress: "5 %", alert: true, state: "Alerte" });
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

  it("l'historique utilise ce même contenu", () => {
    expect(readFileSync(join(process.cwd(), "components/KpiTab.tsx"), "utf8")).toMatch(/loadKpiReportContent\(supabase, brandId, m\)[\s\S]*buildKpiPdf\(\{[^}]*content \}\)/);
  });

  // Faux client : chaque requête est une chaîne dont le résultat dépend de la table ; on note les filtres.
  const fakeDb = (tables: Record<string, { data: unknown; error: unknown }>, seen: string[] = []) => ({
    from: (t: string) => {
      const res = tables[t] ?? { data: null, error: null };
      const chain: Record<string, unknown> = {};
      for (const m of ["select", "eq", "in", "order", "limit", "neq"]) chain[m] = (...a: unknown[]) => { seen.push(`${t}.${m}(${a.map(String).join(",")})`); return chain; };
      chain.maybeSingle = async () => res;
      chain.single = async () => res;
      chain.then = (f: (v: unknown) => unknown, g?: (e: unknown) => unknown) => Promise.resolve(res).then(f, g);
      return chain;
    },
  });
  const okTables = {
    kpi_definitions: { data: defs.map((d) => ({ ...d, target: d.target === null ? null : String(d.target) })), error: null },
    kpi_values: { data: values, error: null },
    kpi_actions: { data: actions.filter((a) => a.status !== "fait"), error: null },
  };

  it("lecture : seules les actions non terminées sont demandées ; une lecture en échec lève une erreur", async () => {
    const seen: string[] = [];
    const c = await loadKpiReportContent(fakeDb(okTables, seen) as never, "b", "2027-02-01");
    expect(c?.rows[0].target).toBe("5 000");
    expect(seen).toContain("kpi_actions.neq(status,fait)");
    await expect(loadKpiReportContent(fakeDb({ ...okTables, kpi_values: { data: null, error: { message: "coupure" } } }) as never, "b", "2027-02-01")).rejects.toThrow();
  });

  it("l'export multi-clients met le contenu complet dans le PDF de chaque marque", async () => {
    const spy = vi.spyOn(pdf, "buildKpiPdf");
    const db = fakeDb({ ...okTables, brand_identity: { data: null, error: null }, content_pillars: { data: [], error: null }, tone_voice: { data: null, error: null }, kpi_reports: { data: { data: EMPTY_KPI, submitted_at: "2027-03-01" }, error: null } });
    await buildClientsZip(db as never, [{ id: "b", name: "Civ'Art", primary_color: null }], "2027-02-01", "Markodience");
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0][0].content?.rows.map((r) => r.name)).toEqual(["Portée", "Engagement", "Dons reçus (FCFA)"]);
    spy.mockRestore();
  });
});
