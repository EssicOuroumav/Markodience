import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import PdfExportButton from "../components/PdfExportButton";
import { buildEditorialPdf, buildPillarsPdf } from "./planPdf";

const text = (doc: { output(): string }) => [...doc.output().matchAll(/\((.*?)\) Tj/g)].map((m) => m[1]).join(" | ");

const pillars = [
  { name: "Savoir-faire", description: "Montrer l'atelier et les coulisses.", examples: ["Avant / après d'un logo", "Timelapse d'une affiche"], pct: 40 },
  { name: "Conseils", description: "Aider les commerçants à mieux communiquer.", examples: [], pct: null },
];
const lines = [
  { channel: "Facebook", period_start: "2026-12-28", period_end: "2027-04-25", entries: [
    { week_number: 2, theme: "Portfolio", content_type: "Inspiration", format: "Carrousel", frequency: "3 par semaine", suggested_time: "18 h" },
    { week_number: 1, theme: "Lancement", content_type: "Annonce", format: "Image", frequency: "3 par semaine", suggested_time: "18 h" },
    { week_number: 3, theme: "", content_type: null, format: "Image", frequency: null, suggested_time: null },
  ] },
  { channel: "Instagram", period_start: "2027-01-04", period_end: "2027-02-01", entries: [{ week_number: 1, theme: "Coulisses", content_type: "Coulisses", format: "Reel", frequency: "2 par semaine", suggested_time: "12 h" }] },
];

describe("PDF des piliers et de la ligne éditoriale", () => {
  it("piliers : chaque pilier avec sa description et ses exemples", () => {
    const t = text(buildPillarsPdf({ brandName: "Civ'Art", pillars, exportDate: "2027-01-15" }));
    expect(t).toContain("PILIERS DE CONTENU");
    expect(t).toContain("Savoir-faire");
    expect(t).toContain("40 %");
    expect(t).toContain("Montrer l'atelier et les coulisses.");
    expect(t).toContain("Avant / après d'un logo");
    expect(t).toContain("Timelapse d'une affiche");
    expect(t).toContain("Conseils");
    expect(t).toContain("Aider les commerçants à mieux communiquer.");
  });

  it("ligne : un tableau par réseau, semaines dans l'ordre, avec leurs dates", () => {
    const t = text(buildEditorialPdf({ brandName: "Civ'Art", lines, exportDate: "2027-01-15" }));
    expect(t).toContain("LIGNE ÉDITORIALE");
    const fb = t.indexOf("Facebook");
    const ig = t.indexOf("Instagram");
    expect(fb).toBeGreaterThan(0);
    expect(ig).toBeGreaterThan(fb);
    expect(t).toMatch(/S1 \| 28\/12\/2026 au 03\/01\/2027 \| Lancement \| Annonce \| Image \| 3 par semaine \| 18 h/);
    expect(t).toMatch(/S2 \| 04\/01\/2027 au 10\/01\/2027 \| Portfolio/);
    expect(t.indexOf("Lancement")).toBeLessThan(t.indexOf("Portfolio"));
    expect(t).toMatch(/S3 \| 11\/01\/2027 au 17\/01\/2027 \| À définir/);
    expect(t).toMatch(/S1 \| 04\/01\/2027 au 10\/01\/2027 \| Coulisses/);
  });

  it("filigrane au palier gratuit, nom d'agence au palier Agence", () => {
    const free = text(buildPillarsPdf({ brandName: "M", pillars, watermark: true }));
    expect(free).toContain("Généré avec Markodience - version gratuite");
    const agency = text(buildEditorialPdf({ brandName: "M", lines, watermark: false, footer: "Studio Kora" }));
    expect(agency).toContain("Studio Kora");
    expect(agency).not.toContain("version gratuite");
    expect(agency).not.toContain("Markodience");
  });

  it("rien à exporter : bouton désactivé avec explication", () => {
    const off = renderToStaticMarkup(createElement(PdfExportButton, { busy: false, onExport: () => {}, emptyReason: "Ajoutez d'abord un pilier." }));
    expect(off).toMatch(/<button[^>]*disabled=""[^>]*>.*Exporter en PDF<\/button>/);
    expect(off).toContain("Ajoutez d&#x27;abord un pilier.");
    const on = renderToStaticMarkup(createElement(PdfExportButton, { busy: false, onExport: () => {}, emptyReason: null }));
    expect(on).not.toMatch(/disabled=""/);
  });

  it("le bouton est sur les deux écrans, avec les réglages d'abonnement", () => {
    for (const f of ["components/PillarsTab.tsx", "components/EditorialTab.tsx"]) expect(readFileSync(join(process.cwd(), f), "utf8")).toContain("<PdfExportButton");
    for (const f of ["app/dashboard/pillars/page.tsx", "app/dashboard/editorial/page.tsx"]) {
      const src = readFileSync(join(process.cwd(), f), "utf8");
      expect(src).toContain("exportWatermark");
      expect(src).toContain("footerBrand(");
    }
  });

  it("réglages d'abonnement obligatoires sur les deux écrans (pas de valeur par défaut sans filigrane), transmis par les deux pages", () => {
    for (const f of ["components/PillarsTab.tsx", "components/EditorialTab.tsx"]) {
      const src = readFileSync(join(process.cwd(), f), "utf8");
      expect(src).toContain("exportOpts: ExportOpts;");
      expect(src).not.toMatch(/exportOpts = \{/);
    }
    for (const f of ["app/dashboard/pillars/page.tsx", "app/dashboard/editorial/page.tsx"])
      expect(readFileSync(join(process.cwd(), f), "utf8")).toContain("watermark: PLANS[plan].exportWatermark, footer: footerBrand(plan, user.user_metadata)");
  });
});
