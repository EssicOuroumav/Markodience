import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { FEATURES, PLAN_BULLETS, priceLine } from "./offer";
import { TABS } from "./tabs";

const root = process.cwd();
const read = (f: string) => readFileSync(join(root, f), "utf8");
const walk = (d: string): string[] =>
  readdirSync(d).flatMap((n) => {
    const p = join(d, n);
    return statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx)$/.test(n) ? [p] : [];
  });

describe("offre publique", () => {
  it("prix en XOF : Gratuit 0, Pro 12 000 par mois, Agence 18 000 par licence et par mois (2 au minimum)", () => {
    expect(priceLine("gratuit")).toBe("0 XOF");
    expect(priceLine("pro")).toBe("12 000 XOF / mois");
    expect(priceLine("agence")).toBe("18 000 XOF / licence / mois (2 licences minimum)");
  });

  it("l'Agence annonce l'invitation des membres ; le Pro ne cite plus d'écran retiré", () => {
    expect(PLAN_BULLETS.agence.join(" ")).toMatch(/invit/i);
    expect(PLAN_BULLETS.pro.join(" ")).not.toMatch(/Lives|règles/i);
  });

  it("page /tarifs : les 3 paliers, leurs prix et un lien d'inscription ; présente dans le plan du site", () => {
    const page = read("app/tarifs/page.tsx");
    expect(page).toContain("priceLine(");
    expect(page).toContain("PLAN_BULLETS");
    expect(page).toContain('href="/signup"');
    expect(read("app/sitemap.ts")).toContain("PUBLIC_PAGES");
    expect(read("lib/site.ts")).toMatch(/PUBLIC_PAGES[\s\S]*"\/tarifs"/);
  });

  it("l'accueil et les cartes de prix lisent la même offre", () => {
    expect(read("app/page.tsx")).toMatch(/from "@\/lib\/offer"/);
    expect(read("components/PricingCards.tsx")).toMatch(/from "@\/lib\/offer"/);
  });

  it("chaque fonction annoncée correspond à un écran du menu qui existe", () => {
    for (const f of FEATURES) {
      expect(TABS.some((t) => t.slug === f.slug), f.title).toBe(true);
      expect(existsSync(join(root, "app", "dashboard", f.slug, "page.tsx")), f.slug).toBe(true);
    }
    expect(FEATURES).toHaveLength(6);
  });

  it("plus aucune mention de Guide Lives, Huit modules, Règles opérationnelles ou siège", () => {
    const files = ["app", "components"].flatMap((d) => walk(join(root, d)));
    const hits = files.filter((f) => /Guide Lives|Huit modules|Règles opérationnelles|si[èe]ge/i.test(readFileSync(f, "utf8")));
    expect(hits).toEqual([]);
  });

  it("le bouton principal de l'accueil mène à l'inscription, en tête de page", () => {
    const page = read("app/page.tsx");
    const hero = page.indexOf("<h1");
    expect(hero).toBeGreaterThan(0);
    expect(page).toContain('const startHref = signedIn ? "/dashboard" : "/signup";');
    const firstCta = page.indexOf("href={startHref}", hero);
    expect(firstCta).toBeGreaterThan(hero);
    expect(firstCta - hero).toBeLessThan(1500);
  });

  it("« Ma marque » est décrite sur l'accueil et sur /tarifs ; la phrase associations et ONG est partagée", () => {
    for (const f of ["app/page.tsx", "app/tarifs/page.tsx"]) {
      expect(read(f), f).toContain("{BRAND_LINE}");
      expect(read(f), f).toContain("{DISCOUNT_LINE}");
    }
  });
});
