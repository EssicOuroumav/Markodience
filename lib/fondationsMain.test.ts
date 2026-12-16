import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { addValue, isBlankFoundations, readFoundations } from "./identityManual";
import { parseFoundations } from "./identity";

describe("mission, vision, valeurs, promesse et slogan à la main", () => {
  it("une fiche sans fondations donne cinq textes vides et aucune valeur", () => {
    const f = readFoundations(null);
    expect(f).toEqual({ mission: "", vision: "", promise: "", slogan: "", key_message: "", values: [] });
    expect(isBlankFoundations(f)).toBe(true);
  });

  it("des fondations en cours d'écriture (mission vide, sans valeur) sont relues telles quelles", () => {
    const f = readFoundations({ mission: "", vision: "Un quartier sans exclusion", values: [] });
    expect(f.vision).toBe("Un quartier sans exclusion");
    expect(isBlankFoundations(f)).toBe(false);
    expect(isBlankFoundations({ ...readFoundations(null), values: [{ name: "Solidarité", description: "" }] })).toBe(false);
  });

  it("des fondations existantes sont lues comme aujourd'hui", () => {
    const full = { mission: "Soigner", vision: "", promise: "", slogan: "Ensemble", key_message: "", values: [{ name: "Solidarité", description: "Agir ensemble" }] };
    expect(readFoundations(full)).toEqual(parseFoundations(full));
  });

  it("« Ajouter une valeur » ajoute une valeur à nommer, six au plus", () => {
    let f = readFoundations(null);
    f = addValue(f);
    expect(f.values).toEqual([{ name: "Nouvelle valeur", description: "" }]);
    for (let i = 0; i < 10; i++) f = addValue(f);
    expect(f.values).toHaveLength(6);
  });
});

describe("fondations écrites à la main, lues partout", () => {
  it("un slogan seul ou une mission sans valeur ne sont pas ignorés par la génération et le PDF", () => {
    expect(parseFoundations({ mission: "", slogan: "Ensemble", values: [] })?.slogan).toBe("Ensemble");
    expect(parseFoundations({ mission: "Soigner", values: [] })?.mission).toBe("Soigner");
    expect(parseFoundations({ mission: "", values: [] })).toBeNull();
    expect(parseFoundations(null)).toBeNull();
  });
  it("une valeur vidée est retirée", () => {
    expect(readFoundations({ mission: "Soigner", values: [{ name: " ", description: "x" }, { name: "Solidarité", description: "" }] }).values).toEqual([{ name: "Solidarité", description: "" }]);
  });
  it("le PDF n'affiche pas de rubrique vide", () => {
    const pdf = readFileSync(join(process.cwd(), "lib/brandGuidePdf.ts"), "utf8");
    expect(pdf).toContain('if (foundations.mission) { label("Mission")');
    expect(pdf).toContain('if (foundations.values.length) label("Valeurs")');
  });
});

describe("écran Ma marque : bloc toujours affiché", () => {
  const src = readFileSync(join(process.cwd(), "components/IdentityTab.tsx"), "utf8");
  it("les cinq textes sont toujours modifiables, avec le bouton d'ajout de valeur", () => {
    expect(src).toMatch(/readFoundations\(identity\.foundations\)/);
    expect(src).not.toMatch(/f\.key === "mission" \|\| foundations\[f\.key\]/);
    expect(src).toContain("Ajouter une valeur");
  });
  it("le bouton IA n'apparaît que si rien n'a été écrit, pour ne rien effacer", () => {
    expect(src).toMatch(/isBlankFoundations\(foundations\) && ai/);
  });
});
