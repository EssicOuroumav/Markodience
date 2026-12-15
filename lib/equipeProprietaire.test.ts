import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { accountView, ownerTeamNote } from "./team";

describe("panneau Équipe du propriétaire du site", () => {
  it("propriétaire avec un abonnement Agence enregistré et actif : panneau visible, suppression du compte toujours impossible", () => {
    const v = accountView({ owner: true, team: null, plan: "agence", subPlan: "agence" });
    expect(v.showTeamPanel).toBe(true);
    expect(v.canDelete).toBe(false);
    expect(ownerTeamNote({ owner: true, team: null, subPlan: "agence" })).toBeNull();
  });

  it("propriétaire sans abonnement Agence (aucun, Pro, ou échu donc gratuit) : pas de panneau, une note explique comment l'obtenir", () => {
    for (const subPlan of [null, undefined, "gratuit", "pro"]) {
      expect(accountView({ owner: true, team: null, plan: "agence", subPlan }).showTeamPanel, String(subPlan)).toBe(false);
      const note = ownerTeamNote({ owner: true, team: null, subPlan });
      expect(note, String(subPlan)).toMatch(/Administration/);
      expect(note).toMatch(/Utilisateurs/);
      expect(note).toMatch(/Agence/);
    }
  });

  it("ce qui ne change pas : client Agence payant oui, client Pro non, membre jamais ; aucune note hors propriétaire", () => {
    expect(accountView({ owner: false, team: null, plan: "agence", subPlan: "agence" }).showTeamPanel).toBe(true);
    expect(accountView({ owner: false, team: null, plan: "agence" }).showTeamPanel).toBe(true);
    expect(accountView({ owner: false, team: null, plan: "pro", subPlan: "pro" }).showTeamPanel).toBe(false);
    expect(accountView({ owner: false, team: { ownerEmail: "a@b.c" }, plan: "agence", subPlan: "agence" }).showTeamPanel).toBe(false);
    expect(accountView({ owner: true, team: { ownerEmail: "a@b.c" }, plan: "agence", subPlan: "agence" }).showTeamPanel).toBe(false);
    expect(ownerTeamNote({ owner: false, team: null, subPlan: null })).toBeNull();
    expect(ownerTeamNote({ owner: true, team: { ownerEmail: "a@b.c" }, subPlan: null })).toBeNull();
  });

  it("Mon compte passe le palier enregistré et affiche la note", () => {
    const page = readFileSync(join(process.cwd(), "app/dashboard/account/page.tsx"), "utf8");
    expect(page).toMatch(/accountView\(\{[^}]*subPlan[^}]*\}\)/);
    expect(page).toMatch(/ownerTeamNote\(/);
    expect(readFileSync(join(process.cwd(), "lib/brand.ts"), "utf8")).toMatch(/subPlan: sub\?\.plan \?\? null/);
  });
});
