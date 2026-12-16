import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import MonthReport from "../components/MonthReport";
import { buildSubmission } from "./kpiMonthReport";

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

  it("refuse une valeur négative ou qui n'est pas un nombre", () => {
    expect(buildSubmission({ defs, inputs: { p: "-3" }, existing: [], postsPlanned: "", best: "", notes: "" })).toEqual({ error: expect.stringMatching(/Portée/) });
    expect(buildSubmission({ defs, inputs: { e: "beaucoup" }, existing: [], postsPlanned: "", best: "", notes: "" })).toEqual({ error: expect.stringMatching(/Engagement/) });
    expect(buildSubmission({ defs, inputs: {}, existing: [], postsPlanned: "x", best: "", notes: "" })).toEqual({ error: expect.stringMatching(/prévues/) });
  });

  it("le bloc affiche un champ par indicateur, la date limite et le bouton d'envoi", () => {
    const html = renderToStaticMarkup(createElement(MonthReport, { brandId: "b", defs, values: [], reports: [], deadlineDay: 5, onSaved: () => {} }));
    expect(html).toContain("Rapport du mois");
    for (const d of defs) expect(html).toContain(d.name);
    expect(html).toContain("Publications prévues");
    expect(html).toContain("Envoyer le rapport");
    expect(html).toMatch(/Rapport à envoyer avant le|Rapport en retard depuis le/);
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
