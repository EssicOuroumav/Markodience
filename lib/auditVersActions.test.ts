import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import AuditReport from "../components/AuditReport";
import { actionTitle, addImprovementAction } from "./auditActions";

const report = { network: "Facebook", score: 48, summary: "Profil à reprendre.", strengths: [], improvements: [
  { title: "Réponses aux messages", description: "Noté 1 sur 5.", priority: "eleve" },
  { title: "Régularité", description: "Noté 2 sur 5.", priority: "modere" },
] };

function fakeDb(o: { existing?: string[]; insertError?: boolean } = {}) {
  const inserted: unknown[] = [];
  return {
    inserted,
    db: { from: () => ({
      select: () => ({ eq: () => ({ eq: async () => ({ data: (o.existing ?? []).map((title) => ({ title })), error: null }) }) }),
      insert: (row: unknown) => { inserted.push(row); return { select: () => ({ single: async () => (o.insertError ? { data: null, error: { code: "42501" } } : { data: { id: "x" }, error: null }) }) }; },
    }) },
  };
}

describe("point d'amélioration vers les actions", () => {
  it("crée l'action « Facebook : Réponses aux messages », à faire", async () => {
    expect(actionTitle("Facebook", "Réponses aux messages")).toBe("Facebook : Réponses aux messages");
    const f = fakeDb();
    expect(await addImprovementAction(f.db as never, "b1", "Facebook", "Réponses aux messages")).toEqual({ ok: true });
    expect(f.inserted).toEqual([{ brand_profile_id: "b1", definition_id: null, title: "Facebook : Réponses aux messages", owner: "", status: "a_faire" }]);
  });

  it("une action déjà présente n'est pas recréée", async () => {
    const f = fakeDb({ existing: ["Facebook : Réponses aux messages"] });
    expect(await addImprovementAction(f.db as never, "b1", "Facebook", "Réponses aux messages")).toEqual({ ok: true });
    expect(f.inserted).toEqual([]);
  });

  it("palier gratuit ou panne : un message, rien n'est créé", async () => {
    const r = await addImprovementAction(fakeDb({ insertError: true }).db as never, "b1", "Facebook", "Régularité");
    expect(r).toEqual({ ok: false, error: expect.stringMatching(/palier payant, et 150 actions au plus/) });
  });

  it("chaque point a son bouton ; « Ajoutée aux actions » quand elle existe déjà", () => {
    const html = renderToStaticMarkup(createElement(AuditReport, { data: report, addedActions: ["Facebook : Réponses aux messages"], onAddAction: () => {} }));
    expect(html).toContain("Ajoutée aux actions");
    expect(html.split("Ajouter aux actions").length - 1).toBe(1);
    const busy = renderToStaticMarkup(createElement(AuditReport, { data: report, addedActions: [], pendingActions: ["Régularité"], onAddAction: () => {} }));
    expect(busy).toMatch(/<button type="button"[^>]*disabled=""[^>]*>.*?Ajouter aux actions/);
    const page = readFileSync(join(process.cwd(), "app/dashboard/audit/page.tsx"), "utf8");
    expect(page).toMatch(/from\("kpi_actions"\)\.select\("title"\)/);
  });
});
