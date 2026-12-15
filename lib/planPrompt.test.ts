import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildImportPrompt, EXAMPLE_START, EXAMPLE_END } from "./planPrompt";
import { validatePlanImport } from "./planImport";
import { ROLES } from "./plan/schemas";

const brand = { name: "Civ'Art", sector: "Médias et divertissement", about: "Studio de design graphique à Abidjan.", channels: ["Instagram", "Facebook"], pillars: ["Avant/Après", "Coulisses"] };

describe("consigne à copier pour une IA de conversation", () => {
  const text = buildImportPrompt(brand);

  it("contient le nom, le secteur, la présentation, les réseaux et les piliers", () => {
    for (const s of ["Civ'Art", "Médias et divertissement", "Studio de design graphique à Abidjan.", "Instagram", "Facebook", "Avant/Après", "Coulisses"]) expect(text).toContain(s);
  });

  it("décrit tous les champs du format d'import", () => {
    for (const k of ["version", "marque", "nom", "secteur", "mission", "slogan", "ton", "faire", "eviter", "piliers", "part", "role", "description", "exemples", "reseaux", "frequence", "format_prioritaire", "heures", "regles", "titre", "texte", "semaine_type", "jour", "series", "jours", "semaines", "debut", "theme", "publications", "date", "pilier", "format", "idee", "accroche", "legende", "leviers_organiques", "action", "indicateurs", "unite", "objectif"]) {
      expect(text, k).toContain(`"${k}"`);
    }
    expect(text).toMatch(/100/); // total des parts
    expect(text).toMatch(/AAAA-MM-JJ/);
  });

  it("l'exemple contenu dans la consigne est accepté par le contrôle d'import", () => {
    const a = text.indexOf(EXAMPLE_START);
    const b = text.indexOf(EXAMPLE_END);
    expect(a).toBeGreaterThan(-1);
    expect(b).toBeGreaterThan(a);
    const example = text.slice(a + EXAMPLE_START.length, b).trim();
    const r = validatePlanImport(example);
    expect(r.ok, JSON.stringify(!r.ok && r.errors)).toBe(true);
  });

  it("donne les rôles permis et les limites du contrôle", () => {
    for (const r of ROLES) expect(text).toContain(r);
    for (const n of ["12 piliers", "10 réseaux", "21 jours", "40 leviers", "2 Mo", "2000"]) expect(text).toContain(n);
  });
  it("ignore les réseaux ou piliers vides dans les listes", () => {
    expect(buildImportPrompt({ ...brand, channels: ["", "Instagram"] })).toContain("Réseaux actuels : Instagram\n");
  });

  it("ne contient aucun identifiant, adresse électronique ni clé", () => {
    const withNoise = buildImportPrompt({ ...brand, about: "Contact : test@exemple.com, clé sk-ant-abcdefghijklmnopqrstuvwxyz" });
    expect(withNoise).not.toMatch(/[\w.+-]+@[\w-]+\.[\w.]+/);
    expect(withNoise).not.toMatch(/sk-[A-Za-z0-9_-]{10,}/);
    expect(text).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/);
  });

  it("la présentation est tronquée et les textes fournis ne cassent pas la consigne", () => {
    const long = buildImportPrompt({ ...brand, about: "x".repeat(5000) });
    expect(long.length).toBeLessThan(text.length + 1500);
  });
});

describe("bouton dans l'écran d'import", () => {
  it("copie dans le presse-papiers sans appeler l'IA", () => {
    const src = readFileSync(join(process.cwd(), "components", "ImportPlanPanel.tsx"), "utf8");
    expect(src).toContain("Copier la consigne pour mon IA");
    expect(src).toContain("clipboard");
    expect(src).toMatch(/writeText\(buildImportPrompt\(/);
    expect(src).toMatch(/catch[\s\S]*setCopied\("error"\)/);
    expect(src).not.toMatch(/callGenerate|\/api\/generate|lib\/api/);
  });
});
