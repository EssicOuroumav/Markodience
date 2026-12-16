import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import MonthReport from "../components/MonthReport";
import { buildSubmission, sendMonthReport } from "./kpiMonthReport";

const defs = [
  { id: "p", metric: "reach", name: "Portée", unit: "" },
  { id: "e", metric: "engagement", name: "Engagement", unit: "" },
  { id: "a", metric: "new_followers", name: "Nouveaux abonnés", unit: "" },
  { id: "f", metric: "posts_done", name: "Publications faites", unit: "" },
  { id: "x", metric: "c_dons", name: "Dons reçus", unit: "FCFA" },
  { id: "m", metric: null, name: "Messages reçus", unit: "" },
];

describe("rapport du mois : une seule saisie", () => {
  it("écrit une valeur par indicateur rempli et la copie dans le rapport", () => {
    const r = buildSubmission({ defs, inputs: { p: "1 200", e: "80", f: "12", x: "5", m: "3,5" }, existing: [], postsPlanned: "15", best: "Vidéo coulisses", notes: "RAS" });
    if ("error" in r) throw new Error(r.error);
    expect(r.values).toEqual([
      { definition_id: "p", value: 1200 }, { definition_id: "e", value: 80 }, { definition_id: "f", value: 12 }, { definition_id: "x", value: 5 }, { definition_id: "m", value: 3.5 },
    ]);
    expect(r.data).toEqual({ reach: 1200, engagement: 80, new_followers: 0, posts_done: 12, posts_planned: 15, custom: { c_dons: 5 }, best_content: "Vidéo coulisses", notes: "RAS" });
  });

  it("un champ vide n'écrit rien et garde la valeur déjà enregistrée dans le rapport", () => {
    const r = buildSubmission({ defs, inputs: { p: "" }, existing: [{ definition_id: "p", value: 900 }], postsPlanned: "", best: "", notes: "" });
    if ("error" in r) throw new Error(r.error);
    expect(r.values).toEqual([]);
    expect(r.data.reach).toBe(900);
  });

  it("un rapport déjà envoyé n'est pas remis à 0 quand on ne change que les notes", () => {
    const r = buildSubmission({ defs: [defs[0]], inputs: {}, existing: [], postsPlanned: "", best: "", notes: "Nouveau", previous: { reach: 900, engagement: 40, new_followers: 2, posts_done: 3, posts_planned: 4, custom: { c_vieux: 7 }, best_content: "", notes: "" } });
    if ("error" in r) throw new Error(r.error);
    expect(r.data).toMatchObject({ reach: 900, engagement: 40, posts_planned: 4, custom: { c_vieux: 7 }, notes: "Nouveau" });
  });

  it("l'envoi écrit les valeurs du mois puis le rapport (date d'envoi, date limite, chiffres)", async () => {
    const calls: { table: string; rows: unknown; conflict: string }[] = [];
    const db = { from: (table: string) => ({ upsert: (rows: unknown, o: { onConflict: string }) => {
      calls.push({ table, rows, conflict: o.onConflict });
      const out = table === "kpi_values" ? { data: [{ id: "v", definition_id: "p", month: "2027-01-01", value: "1200" }], error: null } : { data: { id: "r", month: "2027-01-01", data: {}, submitted_at: "2027-02-01T09:00:00Z", deadline: "2027-02-05" }, error: null };
      return { select: () => Object.assign(Promise.resolve(out), { single: async () => out }) };
    } }) };
    const data = { reach: 1200, engagement: 0, new_followers: 0, posts_done: 0, posts_planned: 0, custom: {}, best_content: "", notes: "" };
    const res = await sendMonthReport(db as never, { brandId: "b", month: "2027-01-01", values: [{ definition_id: "p", value: 1200 }], data, submittedAt: "2027-02-01T09:00:00Z", deadline: "2027-02-05" });
    expect(res.error).toBeNull();
    expect(res.values[0].value).toBe(1200);
    expect(calls[0]).toEqual({ table: "kpi_values", conflict: "definition_id,month", rows: [{ definition_id: "p", value: 1200, brand_profile_id: "b", month: "2027-01-01" }] });
    expect(calls[1]).toEqual({ table: "kpi_reports", conflict: "brand_profile_id,month", rows: { brand_profile_id: "b", month: "2027-01-01", data, submitted_at: "2027-02-01T09:00:00Z", deadline: "2027-02-05" } });
  });

  it("échec d'enregistrement : un message, rien n'est perdu", async () => {
    const fail = (t: string) => ({ from: (table: string) => ({ upsert: () => {
      const out = table === t ? { data: null, error: { message: "panne" } } : table === "kpi_values" ? { data: [], error: null } : { data: {}, error: null };
      return { select: () => Object.assign(Promise.resolve(out), { single: async () => out }) };
    } }) });
    const args = { brandId: "b", month: "2027-01-01", values: [{ definition_id: "p", value: 1 }], data: { reach: 1, engagement: 0, new_followers: 0, posts_done: 0, posts_planned: 0, custom: {}, best_content: "", notes: "" }, submittedAt: "x", deadline: "y" };
    expect((await sendMonthReport(fail("kpi_values") as never, args)).error).toMatch(/gardés/);
    const r2 = await sendMonthReport(fail("kpi_reports") as never, args);
    expect(r2.report).toBeNull();
    expect(r2.error).toMatch(/pas pu être marqué/);
  });

  it("refuse une valeur négative ou qui n'est pas un nombre", () => {
    expect(buildSubmission({ defs, inputs: { p: "-3" }, existing: [], postsPlanned: "", best: "", notes: "" })).toEqual({ error: expect.stringMatching(/Portée/) });
    expect(buildSubmission({ defs, inputs: { e: "beaucoup" }, existing: [], postsPlanned: "", best: "", notes: "" })).toEqual({ error: expect.stringMatching(/Engagement/) });
    expect(buildSubmission({ defs, inputs: {}, existing: [], postsPlanned: "x", best: "", notes: "" })).toEqual({ error: expect.stringMatching(/prévues/) });
  });

  it("le bloc affiche un champ par indicateur, la date limite et le bouton d'envoi", () => {
    const html = renderToStaticMarkup(createElement(MonthReport, { brandId: "b", defs, values: [], reports: [], deadlineDay: 5, onSaved: () => {}, today: "2000-01-01" }));
    expect(html).toContain("Rapport du mois");
    for (const d of defs) expect(html).toContain(d.name);
    expect(html).toContain("Publications prévues");
    expect(html).toContain("Envoyer le rapport");
    expect(html).toMatch(/Rapport à envoyer avant le/);
    const late = renderToStaticMarkup(createElement(MonthReport, { brandId: "b", defs, values: [], reports: [], deadlineDay: 5, onSaved: () => {}, today: "2099-01-01" }));
    expect(late).toContain("Rapport en retard depuis le");
  });

  it("un rapport déjà envoyé : bannière « envoyé »", () => {
    const now = new Date();
    const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
    const html = renderToStaticMarkup(createElement(MonthReport, { brandId: "b", defs, values: [], reports: [{ id: "r", month, data: {}, submitted_at: "2027-01-03T10:00:00Z", deadline: "2027-02-05" }], deadlineDay: 5, onSaved: () => {} }));
    expect(html).toMatch(/envoyé le/);
    expect(html).toContain("Mettre à jour le rapport");
  });

  it("plus aucun autre formulaire de saisie des chiffres sur la page", () => {
    const perf = readFileSync(join(process.cwd(), "components/PerformanceTab.tsx"), "utf8");
    expect(perf).not.toMatch(/recordValue|Valeur de \{monthLabel/);
    expect(perf).toContain("<MonthReport");
    const page = readFileSync(join(process.cwd(), "app/dashboard/kpi/page.tsx"), "utf8");
    expect(page).toMatch(/<KpiTab[\s\S]*historyOnly/);
  });
});
