import { describe, expect, it } from "vitest";
import { SECTORS } from "./sectors";

describe("secteur Design, communication & marketing", () => {
  it("est proposé juste avant « Autre »", () => {
    expect(SECTORS.at(-2)).toBe("Design, communication & marketing");
    expect(SECTORS.at(-1)).toBe("Autre");
  });
  it("les secteurs existants ne changent pas", () => {
    expect(SECTORS.filter((s) => s !== "Design, communication & marketing")).toEqual([
      "Mode & beauté", "Restauration & alimentation", "Hôtellerie & tourisme", "Immobilier", "Éducation & formation", "Santé & bien-être",
      "Technologie & numérique", "Commerce & distribution", "Banque, finance & assurance", "Associations & ONG", "Institutions publiques", "Médias & divertissement", "Autre",
    ]);
  });
});
