import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { aiAvailable } from "./ai/available";

const read = (...p: string[]) => readFileSync(join(process.cwd(), ...p), "utf8");

describe("l'IA est-elle disponible sur ce serveur ?", () => {
  it("non sans clé, oui avec une clé ou avec AI_MOCK=1", () => {
    expect(aiAvailable({})).toBe(false);
    expect(aiAvailable({ ANTHROPIC_API_KEY: "" })).toBe(false);
    expect(aiAvailable({ ANTHROPIC_API_KEY: "   " })).toBe(false);
    expect(aiAvailable({ ANTHROPIC_API_KEY: "une-valeur" })).toBe(true);
    expect(aiAvailable({ AI_MOCK: "1" })).toBe(true);
    expect(aiAvailable({ AI_MOCK: "0" })).toBe(false);
  });

  it("ne renvoie qu'un booléen, jamais la valeur de la clé", () => {
    const r = aiAvailable({ ANTHROPIC_API_KEY: "secret-de-test-123456" });
    expect(typeof r).toBe("boolean");
    expect(JSON.stringify(r)).not.toContain("secret");
  });

  it("le tableau de bord ne transmet au navigateur que ce booléen", () => {
    const layout = read("app", "dashboard", "layout.tsx");
    expect(layout).toContain("aiAvailable()");
    expect(layout).not.toMatch(/ANTHROPIC_API_KEY/);
    const provider = read("components", "AiAvailability.tsx");
    expect(provider).not.toMatch(/process\.env|ANTHROPIC/);
  });
});

describe("écrans sans IA : plus de bouton qui mène à l'erreur", () => {
  for (const f of ["IdentityTab", "PillarsTab", "EditorialTab", "CalendarTab", "AuditTab"]) {
    it(`${f} lit la disponibilité de l'IA`, () => {
      const src = read("components", `${f}.tsx`);
      expect(src).toContain("useAiAvailable");
    });
  }
  it("tout composant de ces écrans qui appelle la génération lit la disponibilité de l'IA", () => {
    const files = ["IdentityTab", "ExtendIdentity", "PillarsTab", "EditorialTab", "CalendarTab", "AuditTab"];
    for (const f of files) {
      const src = read("components", `${f}.tsx`);
      if (src.includes("callGenerate(")) expect(src, f).toMatch(/useAiAvailable\(\)/);
      if (src.includes("callGenerate(")) expect(src, f).toMatch(/!ai\b/);
    }
    // Sous-composants qui reçoivent un bouton de génération : ils le grisent.
    expect(read("components", "editorial", "LineView.tsx")).toMatch(/disabled=\{[^}]*aiOff/);
    expect(read("components", "calendar", "PostPanel.tsx")).toMatch(/disabled=\{[^}]*aiOff/);
  });
  it("le code envoyé au navigateur ne contient ni le nom ni une valeur de clé (si le build existe)", () => {
    const dir = join(process.cwd(), ".next", "static");
    if (!existsSync(dir)) return;
    const walk = (d: string): string[] => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : [p]; });
    const hits = walk(dir).filter((f) => /\.(js|css|json|html)$/.test(f)).filter((f) => /ANTHROPIC_API_KEY|sk-ant-/.test(readFileSync(f, "utf8")));
    expect(hits).toEqual([]);
  });
  it("les écrans proposent la saisie à la main ou l'import quand l'IA manque", () => {
    expect(read("components", "AiAvailability.tsx")).toMatch(/Saisir à la main|Importer un plan/);
  });
  it("l'erreur d'IA réelle reste affichée quand une clé existe", () => {
    expect(read("lib", "ai", "anthropic.ts")).toContain("La génération IA n'est pas configurée sur ce serveur.");
  });
});

describe("page d'accueil honnête", () => {
  const home = read("app", "page.tsx");
  it("ne promet plus ce qui n'existe pas", () => {
    expect(home).not.toContain("3 à 5 grands thèmes");
    expect(home).not.toContain("Huit modules");
    expect(home).not.toContain("Règles opérationnelles");
    expect(home).not.toContain("Guide Lives");
  });
  it("présente l'import et l'IA comme une option", () => {
    expect(home).toMatch(/Importer un plan|import/i);
    expect(home).toMatch(/option/i);
  });
});
