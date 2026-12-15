import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { MENU_TABS } from "./tabs";
import { TAB_ICONS } from "./tabIcons";

describe("menu de gauche dans l'ordre du travail", () => {
  it("Mon travail : Ma marque, Cibles, Audit, Piliers, Ligne éditoriale, Calendrier, Stratégie organique, Performance", () => {
    expect(MENU_TABS.map((t) => t.slug)).toEqual(["identity", "personas", "audit", "pillars", "editorial", "posts", "organic", "kpi"]);
    expect(MENU_TABS[0].label).toBe("Ma marque");
    expect(MENU_TABS[1].label).toMatch(/^Cibles/);
  });

  it("chaque entrée a son icône, et les pages sorties du menu existent toujours", () => {
    for (const t of MENU_TABS) expect(TAB_ICONS[t.slug], t.slug).toBeTruthy();
    for (const slug of ["brand", "assistant", "rules", "lives", "library", "community", "ideas", "plan", "charter", "tone"]) {
      expect(existsSync(join(process.cwd(), "app/dashboard", slug, "page.tsx")), slug).toBe(true);
    }
  });

  it("coches « Terminé » et cadenas de palier toujours affichés", () => {
    const side = readFileSync(join(process.cwd(), "components/Sidebar.tsx"), "utf8");
    expect(side).toMatch(/aria-label="Terminé"/);
    expect(side).toMatch(/Réservé aux paliers payants/);
    expect(side).toMatch(/MENU_TABS\.map/);
  });
});
