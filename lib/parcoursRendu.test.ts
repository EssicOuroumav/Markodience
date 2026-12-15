import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import StartPath from "@/components/StartPath";
import { startPath } from "./startPath";

const all = { identity: true, personas: true, audit: true, pillars: true, editorial: true, posts: true, kpi: true };
const html = (p: ReturnType<typeof startPath>) => renderToStaticMarkup(createElement(StartPath, { path: p }));

describe("rendu du bloc « Par où commencer »", () => {
  it("marque vide : un seul bouton, vers la fiche, et chaque étape a son état", () => {
    const out = html(startPath({ brandId: "b1", presented: false, done: {}, locked: () => false }));
    expect(out).toContain("Étape 1 sur 8");
    expect(out.match(/Commencer ici/g)?.length).toBe(1);
    expect(out).toMatch(/href="\/dashboard\/brands\/b1"[^>]*>Commencer ici/);
    expect(out.match(/À faire/g)?.length).toBe(8);
  });

  it("étape suivante = Piliers : le bouton mène à /dashboard/pillars", () => {
    const out = html(startPath({ brandId: "b1", presented: true, done: { identity: true, personas: true, audit: true }, locked: () => false }));
    expect(out).toMatch(/href="\/dashboard\/pillars"[^>]*>Commencer ici/);
    expect(out.match(/>Fait</g)?.length).toBe(4);
  });

  it("une étape réservée restante : jamais « Parcours terminé », message sur les paliers", () => {
    const p = startPath({ brandId: "b1", presented: true, done: { ...all, kpi: false }, locked: (s) => s === "kpi" });
    expect(p.complete).toBe(false);
    expect(p.next).toBeNull();
    const out = html(p);
    expect(out).not.toContain("Parcours terminé");
    expect(out).not.toContain("Commencer ici");
    expect(out).toContain("réservées aux paliers payants");
  });

  it("8 sur 8 : ligne « Parcours terminé » dépliable", () => {
    const out = html(startPath({ brandId: "b1", presented: true, done: all, locked: () => false }));
    expect(out).toMatch(/<details[^>]*>\s*<summary/);
    expect(out).toContain("Parcours terminé");
  });
});
