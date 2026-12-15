import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { TABS } from "./tabs";

const root = process.cwd();
const walk = (d: string): string[] =>
  readdirSync(d).flatMap((n) => {
    const p = join(d, n);
    return statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx|mjs|js)$/.test(n) ? [p] : [];
  });

describe("retrait du code inutilisé", () => {
  it("les fichiers sont supprimés", () => {
    for (const f of ["components/JourneyBar.tsx", "components/JourneyRestore.tsx", "lib/journey.ts", "lib/journey.test.ts", "app/dashboard/[tab]/page.tsx", "app/api/editorial/validation/route.ts"]) {
      expect(existsSync(join(root, f)), f).toBe(false);
    }
  });

  it("plus aucune référence dans le code de l'application", () => {
    const files = ["app", "components", "lib"].flatMap((d) => walk(join(root, d))).filter((f) => !f.endsWith("codeMort.test.ts"));
    const hits = files.filter((f) => /JourneyBar|JourneyRestore|lib\/journey|\.\/journey"|api\/editorial\/validation/.test(readFileSync(f, "utf8")));
    expect(hits).toEqual([]);
  });

  it("le script de sécurité qui visait l'ancienne route accepte qu'elle n'existe plus (404)", () => {
    const src = readFileSync(join(root, "scripts", "access-control.mjs"), "utf8");
    expect(src).toMatch(/editorial\/validation[\s\S]{0,200}v\.s === 404/);
  });

  it("chaque onglet garde sa propre page (la page générique n'était plus utilisée)", () => {
    for (const t of TABS) expect(existsSync(join(root, "app", "dashboard", t.slug, "page.tsx")), t.slug).toBe(true);
  });
});
