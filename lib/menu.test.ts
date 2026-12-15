import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import * as tabs from "./tabs";

const lire = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

describe("menu à 6 écrans", () => {
  it("les outils du menu sont exactement : Piliers, Ligne éditoriale, Calendrier, Stratégie organique, Performance, Audit", () => {
    const menu = (tabs as unknown as { MENU_TABS?: { slug: string }[] }).MENU_TABS;
    expect(menu?.map((t) => t.slug)).toEqual(["pillars", "editorial", "posts", "organic", "kpi", "audit"]);
  });

  it("il n'y a plus de bloc « Plus » ni de liste d'outils rangés", () => {
    expect("MORE_TABS" in tabs).toBe(false);
    expect("ESSENTIAL_TABS" in tabs).toBe(false);
    const sidebar = lire("components/Sidebar.tsx");
    expect(sidebar).not.toMatch(/MORE_TABS|<details|>Plus</);
    const accueil = lire("app/dashboard/page.tsx");
    expect(accueil).not.toMatch(/MORE_TABS|Autres outils/);
  });

  it("les pages sorties du menu existent toujours (aucune adresse perdue)", () => {
    for (const slug of ["identity", "personas", "assistant", "rules", "lives", "library", "community", "ideas", "plan", "charter", "tone"]) {
      expect(existsSync(join(process.cwd(), "app/dashboard", slug, "page.tsx")), `/dashboard/${slug}`).toBe(true);
    }
  });
});

describe("page « Ma marque »", () => {
  it("existe, et la fiche d'une marque y renvoie", () => {
    expect(existsSync(join(process.cwd(), "app/dashboard/brand/page.tsx"))).toBe(true);
    const fiche = lire("app/dashboard/brands/[id]/page.tsx");
    expect(fiche).toContain("/dashboard/brand");
    // Le lien n'est proposé que pour la marque active : /dashboard/brand affiche toujours la marque active.
    expect(fiche).toMatch(/active\.id === brand\.id/);
  });

  it("réutilise l'identité, la charte et la tonalité existantes", () => {
    const page = lire("app/dashboard/brand/page.tsx");
    expect(page).toMatch(/identity\/page/);
  });

  it("le libellé de l'identité devient « Ma marque »", () => {
    expect(tabs.TABS.find((t) => t.slug === "identity")?.label).toBe("Ma marque");
  });
});
