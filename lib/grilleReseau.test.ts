import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { AUDIT_CRITERIA, criteriaFor, gridReport } from "./auditGrid";
import { buildAuditPdf } from "./auditPdf";
import { MAX_FILES } from "./audit";

const all = (ids: readonly string[], n: number) => Object.fromEntries(ids.map((id) => [id, n]));

describe("grille adaptée au réseau", () => {
  it("les réseaux sociaux gardent les 8 critères actuels", () => {
    for (const n of ["Instagram", "Facebook", "TikTok", "LinkedIn", "YouTube", "Autre"]) expect(criteriaFor(n).map((c) => c.id)).toEqual(AUDIT_CRITERIA.map((c) => c.id));
  });

  it("site web et WhatsApp : 8 critères, dont 2 ou 3 propres", () => {
    for (const n of ["Site web", "WhatsApp"]) {
      const ids = criteriaFor(n).map((c) => c.id);
      expect(ids).toHaveLength(8);
      const own = ids.filter((id) => !AUDIT_CRITERIA.some((c) => c.id === id));
      expect(own.length).toBeGreaterThanOrEqual(2);
      expect(own.length).toBeLessThanOrEqual(3);
    }
    expect(criteriaFor("Site web").map((c) => c.label)).toContain("Lisible sur téléphone");
    expect(criteriaFor("WhatsApp").map((c) => c.label)).toContain("Catalogue");
  });

  it("chaque critère a ses repères 0, 3 et 5", () => {
    for (const n of ["Site web", "WhatsApp", "Instagram"]) for (const c of criteriaFor(n)) for (const k of [0, 3, 5] as const) expect(c.scale[k].length).toBeGreaterThan(10);
  });

  it("score toujours sur 100 avec les critères du réseau", () => {
    const site = criteriaFor("Site web").map((c) => c.id);
    const r = gridReport("Site web", all(site, 5));
    expect(r.ok && r.report.score).toBe(100);
    const missing = gridReport("Site web", all(AUDIT_CRITERIA.map((c) => c.id), 5));
    expect(missing.ok).toBe(false);
  });

  it("un ancien audit (anciens critères) s'affiche comme avant dans le PDF", () => {
    const old = { source: "grille", network: "Site web", score: 50, summary: "Ancien.", strengths: [], improvements: [], notes: all(AUDIT_CRITERIA.map((c) => c.id), 3) };
    const t = [...buildAuditPdf({ brandName: "M", createdAt: "2027-01-15", data: old }).output().matchAll(/\((.*?)\) Tj/g)].map((m) => m[1]).join(" | ");
    expect(t).toContain("Régularité | 3 / 5");
  });

  it("un nouvel audit WhatsApp : le PDF suit l'ordre de la grille remplie", () => {
    const ids = criteriaFor("WhatsApp").map((c) => c.id);
    const data = { source: "grille", network: "WhatsApp", score: 60, summary: "Nouveau.", strengths: [], improvements: [], notes: all(ids, 3) };
    const t = [...buildAuditPdf({ brandName: "M", createdAt: "2027-01-15", data }).output().matchAll(/\((.*?)\) Tj/g)].map((m) => m[1]).join(" | ");
    const pos = criteriaFor("WhatsApp").map((c) => t.indexOf(`${c.label.replace(/'/g, "'")} | 3 / 5`));
    expect(pos.every((p) => p > 0)).toBe(true);
    expect([...pos].sort((a, b) => a - b)).toEqual(pos);
  });

  it("la FAQ donne le même nombre de fichiers que l'écran", () => {
    const faq = readFileSync(join(process.cwd(), "lib/faq.ts"), "utf8");
    expect(faq).toContain(`jusqu’à ${MAX_FILES} fichiers`);
    expect(faq).not.toContain("jusqu’à 5 fichiers");
  });
});
