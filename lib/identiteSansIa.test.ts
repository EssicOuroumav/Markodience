import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildManualIdentity, GOAL_LABELS, saveManualIdentity, type Answers } from "./identityManual";
import { hasTargets } from "./progress";

const full: Answers = {
  brand_name: "ONG AICHA",
  sector: "Associations & ONG",
  offer: " Un programme de soutien aux familles. ",
  segments: ["Mères isolées de 20 à 35 ans", " ", "Donateurs de la diaspora"],
  problem: "Accès difficile aux soins",
  differentiation: "Présence dans les quartiers",
  personality: ["chaleureux", "rigoureux", "proche"],
  goal: "fidelisation",
  channels: ["Facebook", "WhatsApp"],
  avoid: "",
};

function fakeClient(error: unknown = null) {
  const calls: { table: string; row: Record<string, unknown>; opts: unknown }[] = [];
  return {
    calls,
    from(table: string) {
      return { upsert: async (row: Record<string, unknown>, opts: unknown) => { calls.push({ table, row, opts }); return { error }; } };
    },
  };
}

describe("identité mise en place sans IA, à partir des réponses", () => {
  it("positionnement, cibles et objectif viennent des réponses, sans rien inventer", () => {
    const id = buildManualIdentity(full);
    expect(id.positioning).toBe("Un programme de soutien aux familles. Présence dans les quartiers");
    expect(id.target_segments).toEqual([
      { name: "Mères isolées de 20 à 35 ans", description: "Mères isolées de 20 à 35 ans", need: "Accès difficile aux soins" },
      { name: "Donateurs de la diaspora", description: "Donateurs de la diaspora", need: "Accès difficile aux soins" },
    ]);
    expect(id.marketing_objectives).toEqual([{ text: GOAL_LABELS.fidelisation }]);
    expect(GOAL_LABELS.fidelisation).toBe("Fidélisation");
    expect(id.questionnaire.segments).toEqual(["Mères isolées de 20 à 35 ans", "Donateurs de la diaspora"]);
  });

  it("le parcours compte ensuite Ma marque et Cibles comme faites", () => {
    const id = buildManualIdentity(full);
    expect(!!id.positioning).toBe(true);
    expect(hasTargets(id.target_segments, 0)).toBe(true);
  });

  it("enregistre la fiche entière sur la marque", async () => {
    const c = fakeClient();
    const id = await saveManualIdentity(c, "b1", full);
    expect(id).not.toBe("error");
    expect(c.calls).toHaveLength(1);
    expect(c.calls[0]).toMatchObject({ table: "brand_identity", opts: { onConflict: "brand_profile_id" } });
    expect(c.calls[0].row).toMatchObject({ brand_profile_id: "b1", positioning: buildManualIdentity(full).positioning, questionnaire: buildManualIdentity(full).questionnaire });
  });

  it("remplace une fiche précédente entièrement : palette, fondations et charte remises à zéro", async () => {
    const c = fakeClient();
    await saveManualIdentity(c, "b1", full);
    expect(c.calls[0].row).toMatchObject({ visual_palette: null, foundations: null, visual_guide: null });
  });

  it("questionnaire incomplet : rien n'est enregistré, même message que pour l'IA", async () => {
    const c = fakeClient();
    expect(await saveManualIdentity(c, "b1", { ...full, problem: "" })).toBe("Complétez les questions 3 à 6 (au moins un public visé).");
    expect(c.calls).toHaveLength(0);
  });

  it("échec d'enregistrement signalé", async () => {
    expect(await saveManualIdentity(fakeClient({ message: "x" }), "b1", full)).toBe("error");
  });
});

describe("écran Ma marque : deux boutons", () => {
  const src = readFileSync(join(process.cwd(), "components/IdentityTab.tsx"), "utf8");
  it("un bouton sans IA, jamais grisé par l'absence d'IA, à côté du bouton IA", () => {
    expect(src).toContain("Mettre en place mon identité");
    expect(src).toContain("Générer avec l&apos;IA");
    const manual = src.slice(src.indexOf("onClick={setupManually}"), src.indexOf("Mettre en place mon identité"));
    expect(manual).not.toContain("!ai");
    expect(src).toMatch(/saveManualIdentity\(supabase, brandId, q\)/);
    expect(src).toMatch(/notifyProgress\(\)/);
    expect(src).toMatch(/if \(busy\.current\) return;/);
  });
  it("le texte ne dit plus que les réponses servent uniquement à générer", () => {
    expect(src).not.toContain("servent uniquement à générer");
  });
});
