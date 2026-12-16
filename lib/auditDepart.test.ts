import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { applyBaselines, parseBaselines } from "./auditBaselines";

function fakeDb(fail = false) {
  const calls: string[] = [];
  return {
    calls,
    db: { from: (t: string) => ({ update: (row: { baseline: number }) => {
      const parts = [`${t} baseline=${row.baseline}`];
      const chain = {
        eq: (k: string, v: string) => { parts.push(`${k}=${v}`); return chain; },
        is: async (k: string, v: null) => { parts.push(`${k} is ${v}`); calls.push(parts.join(" ")); return { error: fail ? { message: "column metric does not exist" } : null }; },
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
    await applyBaselines(f.db as never, "b1", { reach: 3200, new_followers: 45 });
    expect(f.calls).toEqual([
      "kpi_definitions baseline=3200 brand_profile_id=b1 metric=reach baseline is null",
      "kpi_definitions baseline=45 brand_profile_id=b1 metric=new_followers baseline is null",
    ]);
  });

  it("champs vides : rien n'est écrit ; colonne absente : pas d'erreur", async () => {
    const f = fakeDb();
    await applyBaselines(f.db as never, "b1", {});
    expect(f.calls).toEqual([]);
    await expect(applyBaselines(fakeDb(true).db as never, "b1", { reach: 1 })).resolves.toBeUndefined();
  });

  it("les champs sont dans l'écran d'audit, pour l'IA et pour la grille", () => {
    const src = readFileSync(join(process.cwd(), "components/AuditTab.tsx"), "utf8");
    expect(src).toContain("Chiffres du mois dernier");
    expect(src.match(/parseBaselines\(/g)?.length).toBe(2);
    expect(src.match(/applyBaselines\(/g)?.length).toBe(2);
  });
});
