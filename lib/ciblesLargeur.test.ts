import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import TargetsCard from "../components/identity/TargetsCard";

const segments = [
  { name: "Commerçants", description: "Boutiques d'Abidjan", need: "Des photos lisibles" },
  { name: "Restaurants", description: "Maquis et traiteurs", need: "Un menu clair", channels: "WhatsApp" },
  { name: "Entrepreneurs", description: "Activités qui se lancent", need: "Une image cohérente" },
];

describe("cadre Cibles prioritaires", () => {
  const html = renderToStaticMarkup(createElement(TargetsCard, { segments, onChange: () => {} }));

  it("prend toute la largeur, comme Positionnement et Mission, vision et valeurs", () => {
    expect(html).toMatch(/<article id="cibles" class="[^"]*\blg:col-span-2\b/);
    const tab = readFileSync(join(process.cwd(), "components/IdentityTab.tsx"), "utf8");
    expect(tab).toContain("<TargetsCard");
    expect(tab.match(/lg:col-span-2/g)?.length).toBeGreaterThanOrEqual(2);
  });

  it("range les cibles en grille : 1 colonne sur téléphone, 2 sur écran moyen, 3 sur grand écran", () => {
    const grid = html.match(/<div class="([^"]*\bgrid\b[^"]*)">(?=<div class="rounded-xl bg-canvas)/);
    expect(grid?.[1]).toMatch(/\bmd:grid-cols-2\b/);
    expect(grid?.[1]).toMatch(/\blg:grid-cols-3\b/);
    expect(grid?.[1]).not.toMatch(/(^|\s)grid-cols-/);
  });

  it("garde le contenu, l'ancre et les textes modifiables", () => {
    for (const s of segments) {
      expect(html).toContain(s.name);
      expect(html).toContain(s.need);
    }
    expect(html).toContain("Cibles prioritaires");
    expect(html).toContain("Où le toucher");
    expect(html.match(/rounded-xl bg-canvas/g)).toHaveLength(3);
  });
});
