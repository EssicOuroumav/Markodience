import { describe, expect, it } from "vitest";
import { frequencyFromText, importedLever, isLeverDone, normalizeLever } from "./organicLever";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { validatePlanImport } from "./planImport";

describe("leviers importés : fréquence retrouvée", () => {
  it("reconnaît les fréquences écrites en toutes lettres", () => {
    expect(frequencyFromText("3 fois par semaine")).toBe("weekly");
    expect(frequencyFromText("Chaque jour")).toBe("daily");
    expect(frequencyFromText("Quotidien")).toBe("daily");
    expect(frequencyFromText("hebdomadaire")).toBe("weekly");
    expect(frequencyFromText("2 fois par mois")).toBe("monthly");
    expect(frequencyFromText("Mensuel")).toBe("monthly");
    expect(frequencyFromText("tous les jours")).toBe("daily");
    expect(frequencyFromText("3x/semaine")).toBe("weekly");
    expect(frequencyFromText("Créer du lien avec la communauté chaque semaine pour fidéliser")).toBeNull();
    expect(frequencyFromText("Montrer le savoir-faire")).toBeNull();
  });

  it("un levier importé avec la fréquence dans « Pourquoi » s'affiche avec la bonne fréquence", () => {
    const l = normalizeLever({ title: "Stories", why: "3 fois par semaine", action: "Coulisses de l'atelier" });
    expect(l.frequency).toBe("weekly");
    expect(l.why).toBe("");
  });

  it("un « Pourquoi » qui n'est pas une fréquence reste inchangé, en « Une fois »", () => {
    const l = normalizeLever({ title: "Concours", why: "Gagner des abonnés", action: "Lancer un concours" });
    expect(l).toMatchObject({ frequency: "once", why: "Gagner des abonnés" });
  });

  it("un levier déjà coché garde sa coche : il n'est pas converti", () => {
    const l = normalizeLever({ title: "Stories", why: "Chaque jour", action: "Coulisses" }, true);
    expect(l).toMatchObject({ frequency: "once", why: "Chaque jour" });
    expect(isLeverDone(l, 0, [0], "2027-01-15")).toBe(true);
    const page = readFileSync(join(process.cwd(), "app/dashboard/organic/page.tsx"), "utf8");
    expect(page).toMatch(/normalizeLever\(l, done\.includes\(i\)\)/);
  });

  it("levier écrit à l'import : fréquence, réseau et indicateur à leur place ; fréquence inconnue gardée", () => {
    expect(importedLever({ name: "Réponses", action: "Répondre", frequency: "chaque jour", network: "Facebook", kpi: "Portée", why: "Créer du lien" }))
      .toMatchObject({ title: "Réponses", frequency: "daily", network: "Facebook", kpi: "Portée", why: "Créer du lien" });
    expect(importedLever({ name: "Live", action: "Un live", frequency: "2 fois par semaine, le mardi", network: "", kpi: "", why: "Montrer l'atelier" }))
      .toMatchObject({ frequency: "once", why: "Montrer l'atelier · Fréquence : 2 fois par semaine, le mardi" });
    const apply = readFileSync(join(process.cwd(), "lib/planImportApply.ts"), "utf8");
    expect(apply).toContain("rows.organic.map(importedLever)");
  });

  it("une fréquence déjà choisie n'est jamais remplacée", () => {
    const l = normalizeLever({ title: "Live", why: "Chaque jour", action: "Live", frequency: "monthly" });
    expect(l).toMatchObject({ frequency: "monthly", why: "Chaque jour" });
  });

  it("l'import range fréquence, réseau, indicateur et pourquoi au bon endroit", () => {
    const plan = JSON.parse(readFileSync(join(process.cwd(), "docs", "exemple-import-plan.json"), "utf8"));
    plan.leviers_organiques = [{ nom: "Réponses", action: "Répondre à chaque commentaire", frequence: "chaque jour", reseau: "Facebook", indicateur: "Portée", pourquoi: "Créer du lien" }];
    const r = validatePlanImport(JSON.stringify(plan));
    if (!r.ok) throw new Error(JSON.stringify(r.errors));
    expect(r.rows.organic[0]).toEqual({ name: "Réponses", action: "Répondre à chaque commentaire", frequency: "chaque jour", network: "Facebook", kpi: "Portée", why: "Créer du lien" });
  });
});
