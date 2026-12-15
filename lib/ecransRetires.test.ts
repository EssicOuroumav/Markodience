import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { methodSteps } from "./strategy/evaluate";

const root = process.cwd();
const read = (f: string) => readFileSync(join(root, f), "utf8");
const walk = (d: string): string[] =>
  readdirSync(d).flatMap((n) => {
    const p = join(d, n);
    return statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx|mjs)$/.test(n) ? [p] : [];
  });

const REDIRECTS: Record<string, string> = {
  tone: "/dashboard/brand",
  personas: "/dashboard/brand",
  lives: "/dashboard/posts",
  community: "/dashboard/posts",
  assistant: "/dashboard",
};

describe("retrait des 5 écrans hors menu", () => {
  it("chaque adresse renvoie vers l'outil de remplacement, sans lire de données", () => {
    for (const [slug, to] of Object.entries(REDIRECTS)) {
      const src = read(`app/dashboard/${slug}/page.tsx`);
      expect(src, slug).toContain(`redirect("${to}")`);
      expect(src, slug).not.toMatch(/supabase|from\(/);
    }
  });

  it("les composants qui ne servaient qu'à ces écrans sont retirés et plus personne ne les cite", () => {
    const gone = ["LivesTab", "CommunityTab", "AssistantTab", "PersonasTab"];
    for (const c of gone) expect(existsSync(join(root, "components", `${c}.tsx`)), c).toBe(false);
    const files = ["app", "components", "lib", "scripts"].flatMap((d) => walk(join(root, d))).filter((f) => !f.endsWith("ecransRetires.test.ts"));
    const hits = files.filter((f) => new RegExp(`\\b(${gone.join("|")})\\b`).test(readFileSync(f, "utf8")));
    expect(hits).toEqual([]);
  });

  it("la Tonalité reste dans Ma marque", () => {
    expect(existsSync(join(root, "components", "ToneTab.tsx"))).toBe(true);
    expect(read("app/dashboard/identity/page.tsx")).toContain("ToneTab");
  });

  it("l'étape « Comprendre les publics » ne mène plus vers un écran retiré", () => {
    const steps = methodSteps({ hasIdentity: true, objectives: 1, personas: 0, diagnostic: null, pillars: [], published: 0 } as never);
    const retired = Object.keys(REDIRECTS).map((s) => `/dashboard/${s}`);
    for (const s of steps) expect(retired, s.title).not.toContain(s.href);
  });
});

describe("Plan et Idées : boutons d'IA grisés sans IA", () => {
  it("Idées : bouton désactivé et phrase d'aide quand l'IA manque", () => {
    const src = read("components/IdeasTab.tsx");
    expect(src).toContain("useAiAvailable()");
    expect(src).toMatch(/onClick=\{generate\}[^>]*disabled=\{[^}]*!ai/);
    expect(src).toMatch(/!ai && [\s\S]{0,80}<NoAiNotice/);
  });
  it("Plan : boutons de construction et de reprise désactivés et phrase d'aide quand l'IA manque", () => {
    const src = read("components/PlanBuilder.tsx");
    expect(src).toContain("useAiAvailable()");
    expect(src).toMatch(/onClick=\{build\}[^>]*disabled=\{[^}]*!ai/);
    expect((src.match(/disabled=\{[^}]*!ai/g) ?? []).length).toBeGreaterThanOrEqual(3);
    expect(src).toMatch(/!ai && [\s\S]{0,80}<NoAiNotice/);
  });
});
