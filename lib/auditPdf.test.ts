import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { auditFileName, buildAuditPdf } from "./auditPdf";

const text = (doc: ReturnType<typeof buildAuditPdf>) => [...doc.output().matchAll(/\((.*?)\) Tj/g)].map((m) => m[1]).join(" | ");

const ai = { network: "Facebook", score: 72, summary: "Bonne base, réponses trop lentes.", strengths: [{ title: "Visuels soignés", description: "Couleurs de la marque partout." }],
  improvements: [{ title: "Réponses aux messages", description: "Répondre sous 24 h.", priority: "eleve" }, { title: "Bio", description: "Dire où vous êtes.", priority: "faible" }] };
const grid = { source: "grille", network: "Instagram", score: 55, summary: "Grille remplie à la main pour Instagram : 55 sur 100 (22 points sur 40).", strengths: [],
  improvements: [{ title: "Régularité", description: "Noté 1 sur 5.", priority: "eleve" }],
  notes: { profil: 4, presentation: 3, cta: 2, regularite: 1, visuel: 4, ton: 3, reponses: 2, avis: 3 } };

describe("PDF de l'audit pour le client", () => {
  it("marque, réseau, date, score, résumé, points forts et points d'amélioration avec priorité", () => {
    const t = text(buildAuditPdf({ brandName: "Civ'Art", createdAt: "2027-01-15T10:00:00Z", data: ai, exportDate: "2027-01-16" }));
    for (const s of ["Civ'Art", "Facebook", "15 janvier 2027", "72 / 100", "Bonne base", "Points forts", "Visuels soignés", "Points d'amélioration", "Réponses aux messages", "Priorité élevée", "Priorité faible"]) expect(t).toContain(s);
  });

  it("grille à la main : tableau des critères notés sur 5, sans section Points forts vide", () => {
    const t = text(buildAuditPdf({ brandName: "M", createdAt: "2027-01-15T10:00:00Z", data: grid, exportDate: "2027-01-16" }));
    expect(t).toContain("Notes par critère");
    expect(t).toContain("Profil et logo");
    expect(t).toContain("4 / 5");
    expect(t).not.toContain("Points forts");
  });

  it("filigrane au palier gratuit, pied de page choisi (nom d'agence)", () => {
    expect(text(buildAuditPdf({ brandName: "M", createdAt: "2027-01-15", data: ai, watermark: true }))).toContain("version gratuite");
    const t = text(buildAuditPdf({ brandName: "M", createdAt: "2027-01-15", data: ai, footer: "Agence Lumière" }));
    expect(t).toContain("Agence Lumière");
    expect(t).not.toContain("version gratuite");
  });

  it("nom de fichier propre et bouton sur le résultat", () => {
    expect(auditFileName("Civ'Art", "Facebook", "2027-01-15T10:00:00Z")).toBe("Audit_CivArt_Facebook_2027-01-15.pdf");
    const src = readFileSync(join(process.cwd(), "components/AuditTab.tsx"), "utf8");
    expect(src).toContain("Exporter en PDF");
    expect(src).toMatch(/buildAuditPdf\(/);
  });
});
