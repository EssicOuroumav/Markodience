import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PLAN_BUTTON_ON_FEATURED, planCardClass } from "./offer";

const read = (f: string) => readFileSync(join(process.cwd(), f), "utf8");
const css = () => read("app/globals.css");
const rule = (selector: string) => {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return css().match(new RegExp(`(^|\\n)${esc}\\s*\\{([^}]*)\\}`))?.[2] ?? null;
};
const FILES = ["components/PricingCards.tsx", "app/page.tsx", "app/tarifs/page.tsx"];

describe("cartes de prix aux couleurs de la marque", () => {
  it("Pro : carte mise en avant ; Gratuit et Agence : cartes claires", () => {
    expect(planCardClass("pro")).toContain("plan-card-featured");
    for (const id of ["gratuit", "agence"] as const) {
      expect(planCardClass(id)).toContain("plan-card-tier");
      expect(planCardClass(id)).not.toContain("plan-card-featured");
    }
  });

  it("la carte Pro est un dégradé de la couleur de la marque active, texte blanc, jamais noire", () => {
    const featured = rule(".plan-card-featured");
    expect(featured).not.toBeNull();
    expect(featured).toMatch(/linear-gradient\([^)]*rgb\(var\(--rgb-accent\)\)[^;]*rgb\(var\(--rgb-accent-strong\)\)/);
    expect(featured).toMatch(/color:\s*#fff/);
    expect(featured).not.toMatch(/night|#0|#1[0-9a-f]{5}\b|black/i);
  });

  it("Gratuit et Agence : fond blanc, sans liseré haut", () => {
    const tier = rule(".plan-card-tier");
    expect(tier).not.toBeNull();
    expect(tier).toMatch(/background(-color)?:\s*#fff/);
    expect(tier).not.toMatch(/border-top/); // liseré retiré à la demande du propriétaire (voir cartesPrixEmblemes.test.ts)
  });

  it("dans le tableau de bord, le titre de la carte Pro reste blanc malgré la règle des titres", () => {
    const c = css();
    expect(c).toMatch(/\.studio \.plan-card-featured h2,\s*\.studio \.plan-card-featured h3\s*\{[^}]*color:\s*#fff/);
    expect(c.indexOf(".studio .plan-card-featured h2")).toBeGreaterThan(c.indexOf(".studio h3 {"));
  });

  it("les trois écrans utilisent ces cartes et plus aucun fond noir pour les cartes de prix", () => {
    for (const f of FILES) {
      const src = read(f);
      expect(src, f).toMatch(/planCardClass\(id\)/);
      const cards = src.slice(src.indexOf("planCardClass(id)") - 300, src.indexOf("planCardClass(id)") + 2500);
      expect(cards, f).not.toMatch(/bg-night|#7cb8ff/);
    }
  });

  it("le bouton de la carte Pro est blanc avec le texte de la couleur de la marque", () => {
    expect(PLAN_BUTTON_ON_FEATURED).toMatch(/bg-white/);
    expect(PLAN_BUTTON_ON_FEATURED).toMatch(/text-accent/);
    expect(read("components/PricingCards.tsx")).toMatch(/id === "pro" \? PLAN_BUTTON_ON_FEATURED/);
  });

  it("les badges blancs posés sur le bord de la carte Pro ont un contour de la couleur de la marque", () => {
    expect(read("components/PricingCards.tsx")).toContain('"bg-white text-accent ring-2 ring-accent"');
    expect(read("app/page.tsx")).toMatch(/bg-white[^"]*ring-2 ring-accent">Recommandé/);
  });
});
