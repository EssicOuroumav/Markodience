import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { applyBaselines, baselineNotice, parseBaselines } from "./auditBaselines";

function fakeDb(fail = false, filled: string[] = []) {
  const calls: string[] = [];
  return {
    calls,
    db: { from: (t: string) => ({ update: (row: { baseline: number }) => {
      const parts = [`${t} baseline=${row.baseline}`];
      const chain = {
        eq: (k: string, v: string) => { parts.push(`${k}=${v}`); return chain; },
        is: (k: string, v: null) => ({ select: async () => {
          parts.push(`${k} is ${v}`);
          calls.push(parts.join(" "));
          const metric = parts.find((p) => p.startsWith("metric="))?.slice(7) ?? "";
          return fail ? { data: null, error: { message: "column metric does not exist" } } : { data: filled.includes(metric) ? [] : [{ id: metric }], error: null };
        } }),
      };
      return chain;
    } }) },
  };
}

describe("chiffres de départ pendant l'audit", () => {
  it("lit les 4 champs facultatifs", () => {
    expect(parseBaselines({ reach: "3 200", engagement: "", new_followers: "45", posts_done: "" })).toEqual({ ok: true, values: { reach: 3200, new_followers: 45 } });
    expect(parseBaselines({})).toEqual({ ok: true, values: {} });
  });

  it("valeur négative ou non numérique : message, l'audit n'est pas enregistré", () => {
    expect(parseBaselines({ reach: "-5" })).toEqual({ ok: false, error: expect.stringMatching(/Portée/) });
    expect(parseBaselines({ engagement: "beaucoup" })).toEqual({ ok: false, error: expect.stringMatching(/Engagement/) });
  });

  it("devient le point de départ de l'indicateur de base, seulement s'il est vide", async () => {
    const f = fakeDb();
    const ensured: string[] = [];
    const r = await applyBaselines(f.db as never, "b1", { reach: 3200, new_followers: 45 }, async (_db, id) => { ensured.push(id); return true; });
    expect(ensured).toEqual(["b1"]); // indicateurs de base créés d'abord s'ils manquent (Performance jamais ouvert)
    expect(r).toEqual({ applied: ["Portée", "Nouveaux abonnés"], kept: [] });
    expect(f.calls).toEqual([
      "kpi_definitions baseline=3200 brand_profile_id=b1 metric=reach baseline is null",
      "kpi_definitions baseline=45 brand_profile_id=b1 metric=new_followers baseline is null",
    ]);
  });

  it("champs vides : rien n'est écrit ; colonne absente : pas d'erreur", async () => {
    const f = fakeDb();
    const ensure = async () => true;
    expect(await applyBaselines(f.db as never, "b1", {}, ensure)).toEqual({ applied: [], kept: [] });
    expect(f.calls).toEqual([]);
    expect(await applyBaselines(fakeDb(true).db as never, "b1", { reach: 1 }, async () => { throw new Error("x"); })).toEqual({ applied: [], kept: ["Portée"] });
  });

  it("point de départ déjà rempli : non modifié, et on le dit", async () => {
    const r = await applyBaselines(fakeDb(false, ["engagement"]).db as never, "b1", { reach: 10, engagement: 5 }, async () => true);
    expect(r).toEqual({ applied: ["Portée"], kept: ["Engagement"] });
    expect(baselineNotice(r)).toBe("Point de départ enregistré dans Performance : Portée. Non modifié (déjà rempli ou indisponible) : Engagement.");
    expect(baselineNotice({ applied: [], kept: [] })).toBeNull();
  });

  it("les champs sont dans l'écran d'audit, pour l'IA et pour la grille", () => {
    const src = readFileSync(join(process.cwd(), "components/AuditTab.tsx"), "utf8");
    expect(src).toContain("Chiffres du mois dernier");
    expect(src.match(/parseBaselines\(/g)?.length).toBe(2);
    expect(src.match(/applyBaselines\(/g)?.length).toBe(2);
  });
});
