import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import OrganicTab from "../components/OrganicTab";
import { kpiOptions, loadKpiNames } from "./organicLever";

const lever = (kpi: string) => ({ title: "Live", why: "Créer du lien", action: "Un live par mois", network: "", frequency: "monthly" as const, due: "", kpi });
const options = (html: string) => {
  const part = html.slice(html.indexOf("Indicateur visé"));
  const select = part.slice(0, part.indexOf("</select>"));
  return [...select.matchAll(/<option value="([^"]*)"[^>]*>([^<]*)<\/option>/g)].map((m) => m[2]);
};

describe("indicateur visé : les indicateurs de la marque", () => {
  it("propose Aucun, les indicateurs enregistrés, puis Autre", () => {
    expect(kpiOptions(["Portée", "Engagement", "Dons reçus"])).toEqual(["Portée", "Engagement", "Dons reçus"]);
    const html = renderToStaticMarkup(createElement(OrganicTab, { brandId: "b", levers: [lever("")], initialDone: [], kpiNames: ["Portée", "Engagement", "Dons reçus"] }));
    expect(options(html)).toEqual(["Aucun", "Portée", "Engagement", "Dons reçus", "Autre (à écrire)"]);
  });

  it("sans indicateur enregistré : les 4 de base", () => {
    expect(kpiOptions([])).toEqual(["Portée", "Engagement", "Nouveaux abonnés", "Publications faites"]);
  });

  it("un indicateur qui n'existe plus reste affiché comme Autre, sans être perdu", () => {
    const html = renderToStaticMarkup(createElement(OrganicTab, { brandId: "b", levers: [lever("Ancien indicateur")], initialDone: [], kpiNames: ["Portée"] }));
    expect(html).toMatch(/<option value="__autre" selected="">Autre/);
    expect(html).toContain('value="Ancien indicateur"');
  });

  it("la page lit les indicateurs de la marque, dans l'ordre", async () => {
    const seen: string[] = [];
    const db = (res: { data: unknown; error: unknown }) => ({ from: (t: string) => {
      const c: Record<string, unknown> = {};
      for (const m of ["select", "eq", "order"]) c[m] = (...a: unknown[]) => { seen.push(`${t}.${m}(${a.join(",")})`); return c; };
      c.then = (f: (v: unknown) => unknown) => Promise.resolve(res).then(f);
      return c;
    } });
    expect(await loadKpiNames(db({ data: [{ name: "Portée" }, { name: "Dons reçus" }], error: null }) as never, "b1")).toEqual(["Portée", "Dons reçus"]);
    expect(seen).toEqual(["kpi_definitions.select(name)", "kpi_definitions.eq(brand_profile_id,b1)", "kpi_definitions.order(position)"]);
    const page = readFileSync(join(process.cwd(), "app/dashboard/organic/page.tsx"), "utf8");
    expect(page).toMatch(/loadKpiNames\(supabase, active\.id\)[\s\S]*kpiNames=\{kpiNames\}/);
  });

  it("lecture impossible : les 4 de base et l'indicateur déjà visé restent proposés, sans basculer sur Autre", async () => {
    const broken = { from: () => ({ select: () => ({ eq: () => ({ order: async () => ({ data: null, error: { message: "panne" } }) }) }) }) };
    expect(await loadKpiNames(broken as never, "b1")).toBeNull();
    const html = renderToStaticMarkup(createElement(OrganicTab, { brandId: "b", levers: [lever("Dons reçus")], initialDone: [], kpiNames: null }));
    expect(options(html)).toEqual(["Aucun", "Portée", "Engagement", "Nouveaux abonnés", "Publications faites", "Dons reçus", "Autre (à écrire)"]);
    expect(html).toMatch(/<option value="Dons reçus" selected="">/);
  });
});
