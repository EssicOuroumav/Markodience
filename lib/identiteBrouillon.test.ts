import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { draftSaver, initialAnswers, saveDraft, validateQuestionnaire, type Answers } from "./identityManual";

const full: Answers = {
  brand_name: "ONG AICHA",
  sector: "Associations & ONG",
  offer: "Un programme de soutien aux familles",
  segments: ["Mères isolées de 20 à 35 ans", ""],
  problem: "Accès difficile aux soins",
  differentiation: "Présence dans les quartiers",
  personality: ["chaleureux", "rigoureux", "proche"],
  goal: "notoriete",
  channels: ["Facebook"],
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

describe("brouillon du questionnaire Ma marque", () => {
  it("enregistre seulement le questionnaire, par upsert sur la marque", async () => {
    const c = fakeClient();
    expect(await saveDraft(c, "b1", full)).toBe("saved");
    expect(c.calls).toEqual([{ table: "brand_identity", row: { brand_profile_id: "b1", questionnaire: full }, opts: { onConflict: "brand_profile_id" } }]);
    expect(Object.keys(c.calls[0].row)).not.toContain("positioning");
  });

  it("signale l'échec sans rien perdre", async () => {
    const c = fakeClient({ message: "réseau" });
    expect(await saveDraft(c, "b1", full)).toBe("error");
  });

  it("un brouillon enregistré pré-remplit les champs au retour sur la page", () => {
    const back = initialAnswers({ ...full, offer: "Brouillon gardé" }, "Autre nom", "Autre secteur");
    expect(back.offer).toBe("Brouillon gardé");
    expect(back.brand_name).toBe("ONG AICHA");
    const empty = initialAnswers(null, "ONG AICHA", "Associations & ONG");
    expect(empty).toMatchObject({ brand_name: "ONG AICHA", sector: "Associations & ONG", offer: "", segments: [""], personality: ["", "", ""], goal: "notoriete", channels: [] });
  });

  it("une seule sauvegarde après la dernière frappe, annulée au clic sur un bouton", async () => {
    vi.useFakeTimers();
    try {
      const saved: string[] = [];
      const states: string[] = [];
      const s = draftSaver(async (a) => { saved.push(a.offer); return "saved"; }, (x) => states.push(x), 800);
      s.schedule({ ...full, offer: "a" });
      await vi.advanceTimersByTimeAsync(500);
      s.schedule({ ...full, offer: "ab" });
      await vi.advanceTimersByTimeAsync(799);
      expect(saved).toEqual([]);
      await vi.advanceTimersByTimeAsync(1);
      expect(saved).toEqual(["ab"]);
      expect(states.at(-1)).toBe("saved");
      s.schedule({ ...full, offer: "abc" });
      s.cancel();
      await vi.advanceTimersByTimeAsync(2000);
      expect(saved).toEqual(["ab"]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("réseau coupé : l'indicateur passe en erreur", async () => {
    vi.useFakeTimers();
    try {
      const states: string[] = [];
      const s = draftSaver(() => Promise.reject(new Error("hors ligne")), (x) => states.push(x), 10);
      s.schedule(full);
      await vi.advanceTimersByTimeAsync(10);
      expect(states).toEqual(["saving", "error"]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("l'écran garde le brouillon pendant la saisie et affiche l'état d'enregistrement", () => {
    const src = readFileSync(join(process.cwd(), "components/IdentityTab.tsx"), "utf8");
    expect(src).toMatch(/draftSaver\(\(a\) => saveDraft\(supabase, brandId, a\), setSave\)/);
    expect(src).toMatch(/identity \|\| loading\) return saver\.cancel\(\)/);
    expect(src).toMatch(/initialAnswers\(/);
    expect(src).toMatch(/validateQuestionnaire\(/);
  });
});

describe("validation commune aux deux boutons", () => {
  it("mêmes messages qu'aujourd'hui", () => {
    expect(validateQuestionnaire(full)).toBeNull();
    for (const k of ["offer", "problem", "differentiation"] as const) expect(validateQuestionnaire({ ...full, [k]: "  " })).toBe("Complétez les questions 3 à 6 (au moins un public visé).");
    expect(validateQuestionnaire({ ...full, segments: [" ", ""] })).toBe("Complétez les questions 3 à 6 (au moins un public visé).");
    expect(validateQuestionnaire({ ...full, personality: ["a", "", "c"] })).toBe("Indiquez trois mots décrivant la personnalité de la marque.");
    expect(validateQuestionnaire({ ...full, channels: [] })).toBe("Choisissez au moins un canal.");
  });
});
