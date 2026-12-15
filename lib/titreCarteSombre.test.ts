import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (f: string) => readFileSync(join(process.cwd(), f), "utf8");

describe("titre de la carte sombre (page Abonnement)", () => {
  it("dans le tableau de bord, un titre posé sur un fond sombre reste blanc, quelle que soit la marque active", () => {
    const css = read("app/globals.css");
    const rule = css.match(/\.studio \.bg-night h1,\s*\.studio \.bg-night h2,\s*\.studio \.bg-night h3\s*\{([^}]*)\}/);
    expect(rule, "règle .studio .bg-night h1/h2/h3").not.toBeNull();
    expect(rule![1]).toMatch(/color:\s*(#fff|white|rgb\(255 255 255\))/);
    // placée après la règle générale des titres du tableau de bord, pour l'emporter à spécificité supérieure
    expect(css.indexOf(rule![0])).toBeGreaterThan(css.indexOf(".studio h3 {"));
  });

  it("le titre de la carte Pro est blanc, ceux des cartes Gratuit et Agence restent foncés", () => {
    const src = read("components/PricingCards.tsx");
    expect(src).toMatch(/<h2 className=\{`text-\[22px\]\$\{id === "pro" \? " text-white" : ""\}`\}>\{p\.label\}<\/h2>/);
  });

  it("l'accueil ne change pas : sa carte Pro garde son titre", () => {
    expect(read("app/page.tsx")).toContain('<h3 className="text-[22px]">{p.label}</h3>');
  });

  it("le prix et les puces de la carte Pro restent blancs : la carte est en blanc et aucune règle du tableau de bord ne recolore le texte courant", () => {
    const src = read("components/PricingCards.tsx");
    expect(src).toContain("planCardClass(id)"); // la carte Pro (dégradé de la marque) est en texte blanc : voir cartesPrix.test.ts
    expect(src).toContain('id === "pro" ? "text-white/60" : "text-ink-secondary"');
    const css = read("app/globals.css");
    const studioRules = [...css.matchAll(/([^{}]*\.studio[^{}]*)\{([^}]*)\}/g)];
    for (const [, sel, body] of studioRules) {
      if (!/(^|[^-])color:/.test(body)) continue;
      expect(sel, `règle de couleur sur le texte courant : ${sel.trim()}`).not.toMatch(/\b(p|li|span|ul)\b\s*(,|$)/);
    }
  });
});
