import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import LeverBank from "../components/LeverBank";
import { addFromBank, LEVER_BANK } from "./organicBank";
import { FREQUENCIES } from "./organicLever";
import { MAX_LEVERS } from "./strategyEdit";

describe("leviers courants, sans IA", () => {
  it("au moins 10 leviers complets, sans doublon de titre", () => {
    expect(LEVER_BANK.length).toBeGreaterThanOrEqual(10);
    expect(new Set(LEVER_BANK.map((l) => l.title)).size).toBe(LEVER_BANK.length);
    for (const l of LEVER_BANK) {
      expect(l.title.length).toBeGreaterThan(3);
      expect(l.title.length).toBeLessThanOrEqual(60);
      expect(l.why.length).toBeGreaterThan(10);
      expect(l.action.length).toBeGreaterThan(10);
      expect(FREQUENCIES).toContain(l.frequency);
      expect(l.kpi.length).toBeGreaterThan(3);
    }
  });

  it("les leviers choisis s'ajoutent à la fin, sans doublon", () => {
    const existing = [{ ...LEVER_BANK[0] }];
    const r = addFromBank(existing, [0], [LEVER_BANK[0].title, LEVER_BANK[1].title, LEVER_BANK[2].title]);
    expect(r.levers.map((l) => l.title)).toEqual([LEVER_BANK[0].title, LEVER_BANK[1].title, LEVER_BANK[2].title]);
    expect(r.done).toEqual([0]);
    expect(r.added).toBe(2);
  });

  it("la limite de 40 leviers est respectée avec un message", () => {
    const full = Array.from({ length: MAX_LEVERS - 1 }, (_, i) => ({ title: `L${i}`, why: "", action: "A" }));
    const r = addFromBank(full, [], LEVER_BANK.slice(0, 3).map((l) => l.title));
    expect(r.levers).toHaveLength(MAX_LEVERS);
    expect(r.refused).toMatch(/40 leviers/);
  });

  it("la liste affiche chaque levier à cocher avec sa fréquence et son indicateur", () => {
    const html = renderToStaticMarkup(createElement(LeverBank, { existing: [LEVER_BANK[0].title], onAdd: () => {}, onClose: () => {} }));
    for (const l of LEVER_BANK.slice(1)) expect(html).toContain(l.title.replace(/'/g, "&#x27;"));
    expect(html).toContain("Déjà ajouté");
    expect(html).toContain('type="checkbox"');
  });

  it("le bouton est sur l'écran vide et à côté de « Ajouter un levier », sans appel à l'IA", () => {
    const src = readFileSync(join(process.cwd(), "components/OrganicTab.tsx"), "utf8");
    expect(src.split("Choisir des leviers courants").length - 1).toBeGreaterThanOrEqual(2);
    expect(src).not.toMatch(/callGenerate|\/api\/generate/);
    const bank = readFileSync(join(process.cwd(), "components/LeverBank.tsx"), "utf8");
    expect(bank).not.toMatch(/callGenerate|\/api\/generate/);
  });
});
