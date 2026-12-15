import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PLAN_BUTTON_OUTLINE, PLAN_BUTTON_SOLID, PLAN_EMBLEM, planButtonClass, planCardClass } from "./offer";

const read = (f: string) => readFileSync(join(process.cwd(), f), "utf8");
const rule = (selector: string) => {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return read("app/globals.css").match(new RegExp(`(^|\\n)${esc}\\s*\\{([^}]*)\\}`))?.[2] ?? null;
};
const FILES = ["components/PricingCards.tsx", "app/page.tsx", "app/tarifs/page.tsx"];

describe("cartes de prix : emblèmes, sans liseré ni bouton en dégradé", () => {
  it("aucune carte n'a de liseré en haut", () => {
    for (const sel of [".plan-card", ".plan-card-tier", ".plan-card-featured", ".plan-card-agence"]) {
      expect(rule(sel) ?? "", sel).not.toMatch(/border-top/);
    }
  });

  it("boutons Gratuit et Agence sans dégradé : contour pour Gratuit, plein pour Agence", () => {
    expect(PLAN_BUTTON_OUTLINE).toMatch(/border-2/);
    expect(PLAN_BUTTON_OUTLINE).toMatch(/border-accent/);
    expect(PLAN_BUTTON_OUTLINE).toMatch(/bg-transparent/);
    expect(PLAN_BUTTON_OUTLINE).toMatch(/text-accent/);
    expect(PLAN_BUTTON_SOLID).toMatch(/bg-accent/);
    expect(PLAN_BUTTON_SOLID).toMatch(/text-white/);
    for (const b of [PLAN_BUTTON_OUTLINE, PLAN_BUTTON_SOLID]) expect(b).not.toMatch(/gradient|btn-primary/);
    expect(planButtonClass("gratuit")).toBe(PLAN_BUTTON_OUTLINE);
    expect(planButtonClass("agence")).toBe(PLAN_BUTTON_SOLID);
  });

  it("chaque palier a son emblème : pousse, étincelle, équipe", () => {
    expect(PLAN_EMBLEM).toEqual({ gratuit: "Sprout", pro: "Sparkles", agence: "Users" });
    const emblem = rule(".plan-emblem");
    expect(emblem).toMatch(/width:\s*44px/);
    expect(emblem).toMatch(/height:\s*44px/);
    expect(emblem).toMatch(/border-radius:\s*(50%|9999px)/);
    expect(read("components/PlanEmblem.tsx")).toMatch(/Sprout[\s\S]*Sparkles[\s\S]*Users/);
  });

  it("Agence : fond teinté de la couleur de la marque ; Gratuit reste blanche", () => {
    expect(planCardClass("agence")).toContain("plan-card-agence");
    expect(planCardClass("gratuit")).not.toContain("plan-card-agence");
    expect(rule(".plan-card-agence")).toMatch(/rgb\(var\(--rgb-accent-soft\)\)/);
    expect(rule(".plan-card-tier")).toMatch(/background(-color)?:\s*#fff/);
  });

  it("les trois écrans affichent l'emblème et ces boutons, sans btn-primary pour Gratuit et Agence", () => {
    for (const f of FILES) {
      const src = read(f);
      expect(src, f).toMatch(/<PlanEmblem id=\{id\}/);
      expect(src, f).toMatch(/planButtonClass\(id\)/);
      const start = src.indexOf("planCardClass(id)");
      expect(src.slice(start, start + 4000), f).not.toMatch(/btn-primary|btn-secondary/);
    }
  });

  it("sur la carte Agence teintée, l'emblème reste un cercle visible (blanc, contour de la couleur de la marque)", () => {
    const r = rule(".plan-card-agence .plan-emblem");
    expect(r).toMatch(/background:\s*#fff/);
    expect(r).toMatch(/rgb\(var\(--rgb-accent\)/);
  });
});
