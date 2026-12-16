import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import AuditScale from "../components/AuditScale";
import { AUDIT_CRITERIA, noteHint } from "./auditGrid";

describe("échelle concrète de la grille d'audit", () => {
  it("les 8 critères gardent leur ordre et ont trois repères 0, 3 et 5 distincts", () => {
    expect(AUDIT_CRITERIA.map((c) => c.id)).toEqual(["profil", "presentation", "cta", "regularite", "visuel", "ton", "reponses", "avis"]);
    for (const c of AUDIT_CRITERIA) {
      const s = c.scale;
      for (const t of [s[0], s[3], s[5]]) expect(t.trim().length).toBeGreaterThan(10);
      expect(new Set([s[0], s[3], s[5]]).size).toBe(3);
    }
  });

  it("info-bulle : repère exact sur 0, 3 et 5 ; « entre » pour 1, 2 et 4", () => {
    const c = AUDIT_CRITERIA.find((x) => x.id === "regularite")!;
    expect(noteHint(c, 0)).toBe(`0 : ${c.scale[0]}`);
    expect(noteHint(c, 3)).toBe(`3 : ${c.scale[3]}`);
    expect(noteHint(c, 5)).toBe(`5 : ${c.scale[5]}`);
    expect(noteHint(c, 1)).toBe("1 : entre 0 et 3");
    expect(noteHint(c, 2)).toBe("2 : entre 0 et 3");
    expect(noteHint(c, 4)).toBe("4 : entre 3 et 5");
  });

  it("l'écran affiche les repères sous chaque critère et en info-bulle", () => {
    const src = readFileSync(join(process.cwd(), "components/AuditTab.tsx"), "utf8");
    expect(src).toMatch(/<AuditScale scale=\{c\.scale\} \/>/);
    const c = AUDIT_CRITERIA.find((x) => x.id === "regularite")!;
    const html = renderToStaticMarkup(createElement(AuditScale, { scale: c.scale }));
    for (const n of [0, 3, 5] as const) expect(html).toContain(`<b class="font-semibold text-ink">${n}</b> : ${c.scale[n].replace(/'/g, "&#x27;")}`);
    expect(src).toMatch(/title=\{noteHint\(c, n\)\}/);
  });
});
