import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { BASE_METRICS, planSync, syncIndicators } from "./kpiUnify";

const read = (f: string) => readFileSync(join(process.cwd(), f), "utf8");

describe("migration : colonne metric", () => {
  it("ajoute metric (base ou c_clé) et l'unicité par marque", () => {
    const f = readdirSync(join(process.cwd(), "supabase/migrations")).find((n) => n.includes("kpi_metric"));
    expect(f).toBeTruthy();
    const sql = read(`supabase/migrations/${f}`);
    expect(sql).toMatch(/alter table kpi_definitions add column if not exists metric text/);
    expect(sql).toMatch(/reach\|engagement\|new_followers\|posts_done\|c_/);
    expect(sql).toMatch(/create unique index if not exists \w+ on kpi_definitions \(brand_profile_id, metric\) where metric is not null/);
  });
});

describe("indicateurs de base et reprise des rapports", () => {
  it("les 4 indicateurs de base, dans l'ordre", () => {
    expect(BASE_METRICS.map((m) => [m.metric, m.name])).toEqual([["reach", "Portée"], ["engagement", "Engagement"], ["new_followers", "Nouveaux abonnés"], ["posts_done", "Publications faites"]]);
  });

  it("marque vide : crée les 4 de base et ceux des objectifs ; rien la seconde fois", () => {
    const custom = [{ key: "c_dons", label: "Dons reçus", unit: "FCFA" }];
    const p = planSync([], [], [], custom);
    expect(p.defs.map((d) => [d.metric, d.name, d.position])).toEqual([["reach", "Portée", 0], ["engagement", "Engagement", 1], ["new_followers", "Nouveaux abonnés", 2], ["posts_done", "Publications faites", 3], ["c_dons", "Dons reçus", 4]]);
    expect(p.defs[4].unit).toBe("FCFA");
    const existing = p.defs.map((d, i) => ({ id: `d${i}`, metric: d.metric }));
    expect(planSync(existing, [], [], custom).defs).toEqual([]);
  });

  it("reprend les chiffres des rapports sans écraser une valeur présente", () => {
    const defs = [{ id: "p", metric: "reach" }, { id: "e", metric: "engagement" }, { id: "x", metric: "c_dons" }];
    const reports = [{ month: "2027-01-01", data: { reach: 1200, engagement: 80, custom: { c_dons: 5 } } }];
    const p = planSync(defs, [{ definition_id: "e", month: "2027-01-01" }], reports, []);
    expect(p.values).toEqual([{ definition_id: "p", month: "2027-01-01", value: 1200 }, { definition_id: "x", month: "2027-01-01", value: 5 }]);
  });

  it("erreur (colonne absente, écriture refusée) : rien ne casse, la page garde ses données", async () => {
    const db = { from: () => ({ select: () => ({ eq: async () => ({ data: null, error: { message: "column metric does not exist" } }) }) }) };
    await expect(syncIndicators(db as never, "b1", [], [])).resolves.toBe(false);
  });

  it("écriture refusée (définitions ou valeurs) : false, sans exception", async () => {
    const fake = (fail: "defs" | "values") => ({
      from: (t: string) => ({
        select: () => ({ eq: async () => ({ data: t === "kpi_definitions" ? [] : [], error: null }) }),
        insert: () => {
          const res = { data: null, error: fail === "defs" && t === "kpi_definitions" ? { message: "quota" } : fail === "values" && t === "kpi_values" ? { message: "refus" } : null };
          return { select: async () => (t === "kpi_definitions" && fail === "values" ? { data: [{ id: "d0", metric: "reach" }], error: null } : res), then: (f: (v: unknown) => unknown) => Promise.resolve(res).then(f) };
        },
      }),
    });
    await expect(syncIndicators(fake("defs") as never, "b1", [], [])).resolves.toBe(false);
    await expect(syncIndicators(fake("values") as never, "b1", [{ month: "2027-01-01", data: { reach: 5 } }], [])).resolves.toBe(false);
  });

  it("seuls les indicateurs créés à la main ont un bouton supprimer", () => {
    const src = read("components/PerformanceTab.tsx");
    expect(src).toMatch(/\{!d\.metric && <button type="button" aria-label=\{`Supprimer \$\{d\.name\}`\}/);
    const page = read("app/dashboard/kpi/page.tsx");
    expect(page).toMatch(/withMetric\.error \? supabase\.from\("kpi_definitions"\)\.select\(DEF_SELECT\)/);
  });
});
