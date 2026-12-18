import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import ReportHistoryItem from "../components/ReportHistoryItem";
import { REPORT_DELETED_EVENT, afterReportDeleted, confirmDeleteText, deleteMonthReport, reportDeletedDetail } from "./kpiMonthReport";
import { planSync } from "./kpiUnify";

type Call = { table: string; op: string; filters: string[] };

/** Base simulée : enregistre chaque suppression (table + filtres) et répond selon le scénario. */
function fakeDb(o: { reportRows?: number; reportError?: boolean; valuesError?: boolean } = {}) {
  const calls: Call[] = [];
  return {
    calls,
    db: {
      from: (table: string) => ({
        delete: () => {
          const c: Call = { table, op: "delete", filters: [] };
          calls.push(c);
          const chain = {
            eq: (k: string, v: string) => { c.filters.push(`${k}=${v}`); return chain; },
            select: async () => {
              if (table === "kpi_reports") return o.reportError ? { data: null, error: { message: "x" } } : { data: Array.from({ length: o.reportRows ?? 1 }, () => ({ id: "r" })), error: null };
              return o.valuesError ? { data: null, error: { message: "x" } } : { data: [{ id: "v1" }, { id: "v2" }], error: null };
            },
          };
          return chain;
        },
      }),
    },
  };
}

describe("supprimer un rapport du mois", () => {
  it("rapport d'abord, puis chiffres du mois, filtrés par marque et par mois, et rien d'autre", async () => {
    const f = fakeDb();
    expect(await deleteMonthReport(f.db as never, "b1", "2026-12-01")).toEqual({ ok: true, warning: null });
    expect(f.calls).toEqual([
      { table: "kpi_reports", op: "delete", filters: ["brand_profile_id=b1", "month=2026-12-01"] },
      { table: "kpi_values", op: "delete", filters: ["brand_profile_id=b1", "month=2026-12-01"] },
    ]);
  });

  it("rapport refusé (0 ligne, palier gratuit) ou en erreur : aucun chiffre supprimé, message", async () => {
    for (const o of [{ reportRows: 0 }, { reportError: true }]) {
      const f = fakeDb(o);
      expect(await deleteMonthReport(f.db as never, "b1", "2026-12-01")).toEqual({ ok: false, error: expect.stringMatching(/n'a pas été supprimé/) });
      expect(f.calls.map((c) => c.table)).toEqual(["kpi_reports"]);
    }
  });

  it("chiffres en erreur après un rapport supprimé : le message le dit", async () => {
    const r = await deleteMonthReport(fakeDb({ valuesError: true }).db as never, "b1", "2026-12-01");
    expect(r).toEqual({ ok: true, warning: expect.stringMatching(/chiffres de ce mois n'ont pas pu être supprimés/) });
  });

  it("la confirmation nomme le mois ; annulée, rien n'est supprimé", async () => {
    expect(confirmDeleteText("2026-12-01")).toBe("Supprimer le rapport de décembre 2026 et les chiffres de ce mois ? Cette action est définitive.");
    const f = fakeDb();
    const ask = vi.fn(() => false);
    expect(await deleteMonthReport(f.db as never, "b1", "2026-12-01", ask)).toEqual({ ok: false, error: null });
    expect(ask).toHaveBeenCalledWith(confirmDeleteText("2026-12-01"));
    expect(f.calls).toEqual([]);
  });

  it("après suppression, syncIndicators ne recrée pas les chiffres du mois supprimé", () => {
    const defs = [{ id: "d1", metric: "reach", name: "Portée" }];
    const remaining = [{ month: "2026-11-01", data: { reach: 900 } }];
    const plan = planSync(defs as never, [], remaining as never, []);
    expect(plan.values.map((v) => v.month)).toEqual(["2026-11-01"]);
  });

  it("les trois parties de l'écran se mettent à jour, autres mois inchangés", () => {
    const reports = [{ id: "a", month: "2026-12-01" }, { id: "b", month: "2026-11-01" }];
    const values = [{ id: "v1", definition_id: "d1", month: "2026-12-01", value: 5 }, { id: "v2", definition_id: "d1", month: "2026-11-01", value: 3 }];
    const next = afterReportDeleted({ reports, values }, reportDeletedDetail("2026-12-01", { warning: null }));
    expect(next.reports).toEqual([{ id: "b", month: "2026-11-01" }]);
    expect(next.values).toEqual([{ id: "v2", definition_id: "d1", month: "2026-11-01", value: 3 }]);
    for (const f of ["components/KpiTab.tsx", "components/MonthReport.tsx", "components/PerformanceTab.tsx"]) {
      const src = readFileSync(join(process.cwd(), f), "utf8");
      expect(src).toContain("REPORT_DELETED_EVENT");
      expect(src).toContain("afterReportDeleted(");
    }
    expect(REPORT_DELETED_EVENT).toBe("markodience:kpi-report-deleted");
  });

  it("bouton corbeille à côté de « PDF », nommé avec le mois", () => {
    const html = renderToStaticMarkup(createElement(ReportHistoryItem, { report: { id: "a", month: "2026-12-01", data: {}, submitted_at: "2026-12-03T10:00:00Z", deadline: "2027-01-05" }, busy: false, onPdf: () => {}, onDelete: () => {} }));
    expect(html).toContain('aria-label="Supprimer le rapport de décembre 2026"');
    expect(html.indexOf(">PDF<")).toBeLessThan(html.indexOf("Supprimer le rapport"));
  });

  it("export PDF : le mois supprimé n'existe plus (l'export lit le rapport du mois en base)", () => {
    const src = readFileSync(join(process.cwd(), "lib/multiExport.ts"), "utf8");
    expect(src).toMatch(/from\("kpi_reports"\)\.select\("data, submitted_at"\)\.eq\("brand_profile_id", b\.id\)\.eq\("month", month\)/);
    expect(src).toContain("if (report && data)");
  });

  it("chiffres restés en base : l'écran les garde (il ne contredit pas la base), le rapport disparaît", async () => {
    const res = await deleteMonthReport(fakeDb({ valuesError: true }).db as never, "b1", "2026-12-01");
    if (!res.ok) throw new Error("attendu ok");
    const d = reportDeletedDetail("2026-12-01", res);
    expect(d).toEqual({ month: "2026-12-01", valuesDeleted: false });
    const values = [{ id: "v1", month: "2026-12-01" }];
    expect(afterReportDeleted({ reports: [{ month: "2026-12-01" }], values }, d)).toEqual({ reports: [], values });
  });

  it("l'événement envoyé porte le résultat réel ; chaque partie applique afterReportDeleted au détail reçu", () => {
    const tab = readFileSync(join(process.cwd(), "components/KpiTab.tsx"), "utf8");
    expect(tab).toContain("detail: reportDeletedDetail(month, res)");
    for (const f of ["components/KpiTab.tsx", "components/MonthReport.tsx", "components/PerformanceTab.tsx"])
      expect(readFileSync(join(process.cwd(), f), "utf8")).toMatch(/afterReportDeleted\(\{ (reports|values): (rs|vs) \}, d\)/);
  });
});
