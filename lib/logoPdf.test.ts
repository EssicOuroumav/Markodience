import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildBrandGuidePdf } from "./brandGuidePdf";
import { buildKpiPdf, type KpiPdfInput } from "./kpiPdf";
import { fitLogo, loadLogoForPdf } from "./pdfLogo";

// Image PNG 1 × 1 (rouge) et JPEG minimal valide.
const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
const read = (f: string) => readFileSync(join(process.cwd(), f), "utf8");
const pdfString = (doc: { output: (t: "arraybuffer") => ArrayBuffer }) => Buffer.from(doc.output("arraybuffer")).toString("latin1");
const images = (s: string) => (s.match(/\/Subtype \/Image/g) ?? []).length;

describe("logo de la marque dans les PDF", () => {
  it("le logo garde ses proportions et tient dans 40 mm × 22 mm", () => {
    expect(fitLogo(400, 100)).toEqual({ w: 40, h: 10 });
    expect(fitLogo(100, 400)).toEqual({ w: 5.5, h: 22 });
    expect(fitLogo(200, 200)).toEqual({ w: 22, h: 22 });
    expect(fitLogo(0, 100)).toBeNull();
    expect(fitLogo(Number.NaN, 10)).toBeNull();
  });

  it("guide de marque : avec un logo, la première page contient l'image ; sans logo, aucune image", () => {
    const base = { brandName: "Civ'Art", color: "#6b21a8", identity: null, exportDate: "2026-12-15" };
    const withLogo = pdfString(buildBrandGuidePdf({ ...base, logo: PNG }));
    const without = pdfString(buildBrandGuidePdf(base));
    expect(images(withLogo)).toBeGreaterThan(0); // l'image et, pour un PNG transparent, son masque
    expect(images(without)).toBe(0);
  });

  it("rapport de performance : avec un logo, l'image est présente ; sans logo, aucune image", () => {
    const base = { brandName: "Civ'Art", month: "2026-11", data: {} as KpiPdfInput["data"], exportDate: "2026-12-15", color: "#6b21a8" };
    expect(images(pdfString(buildKpiPdf({ ...base, logo: PNG })))).toBeGreaterThan(0);
    expect(images(pdfString(buildKpiPdf(base)))).toBe(0);
  });

  it("logo illisible : le PDF se génère quand même, sans image et sans erreur", () => {
    const bad = "data:image/png;base64,AAAA";
    expect(() => buildBrandGuidePdf({ brandName: "X", color: null, identity: null, logo: bad })).not.toThrow();
    expect(images(pdfString(buildBrandGuidePdf({ brandName: "X", color: null, identity: null, logo: bad })))).toBe(0);
    expect(() => buildKpiPdf({ brandName: "X", month: "2026-11", data: {} as KpiPdfInput["data"], logo: bad })).not.toThrow();
  });

  it("chargement du logo : sans adresse ou si l'adresse répond en erreur, rien n'est renvoyé et rien ne plante", async () => {
    expect(await loadLogoForPdf(null)).toBeNull();
    expect(await loadLogoForPdf("https://x.test/logo.png", async () => new Response(null, { status: 404 }))).toBeNull();
    expect(await loadLogoForPdf("https://x.test/logo.png", async () => { throw new Error("réseau"); })).toBeNull();
    const png = Buffer.from(PNG.split(",")[1], "base64");
    expect(await loadLogoForPdf("https://x.test/logo.png", async () => new Response(png, { status: 200, headers: { "content-type": "image/png" } }))).toBe(PNG);
  });

  it("les trois exports passent le logo : guide, rapport, export multi-clients", () => {
    expect(read("components/CharterTab.tsx")).toMatch(/loadLogoForPdf\(logoUrl\)/);
    expect(read("components/KpiTab.tsx")).toMatch(/loadLogoForPdf\(logoUrl\)/);
    expect(read("app/dashboard/kpi/page.tsx")).toMatch(/logoUrl=\{active\.logo_url\}/);
    const zip = read("lib/multiExport.ts");
    expect(zip).toMatch(/loadLogoForPdf\(b\.logo_url\)/);
    expect(zip.match(/logo(,| })/g)?.length ?? 0).toBeGreaterThanOrEqual(2);
    expect(read("app/dashboard/brands/page.tsx")).toMatch(/logo_url: p\.logo_url/);
  });

  it("le logo est dessiné une seule fois, sur la première page, sans dépasser 40 × 22 mm (guide et rapport)", () => {
    const pillars = Array.from({ length: 30 }, (_, i) => ({ name: `Pilier ${i}`, description: "Texte ".repeat(40) }));
    const docs = [
      buildBrandGuidePdf({ brandName: "Civ'Art", color: "#6b21a8", identity: null, pillars, logo: PNG }),
      buildKpiPdf({ brandName: "Civ'Art", month: "2026-11", data: {} as KpiPdfInput["data"], logo: PNG }),
    ];
    const MM = 72 / 25.4; // points par millimètre
    for (const doc of docs) {
      const pages = (doc.internal as unknown as { pages: (string[] | null)[] }).pages.slice(1).map((p) => (p ?? []).join("\n"));
      const draws = pages.map((p) => [...p.matchAll(/([\d.]+) 0 0 ([\d.]+) [\d.-]+ [\d.-]+ cm\s*\/I\d+ Do/g)]);
      expect(draws[0], "première page").toHaveLength(1);
      expect(draws.slice(1).flat(), "autres pages").toHaveLength(0);
      const [, w, h] = draws[0][0];
      expect(Number(w) / MM).toBeLessThanOrEqual(40.01);
      expect(Number(h) / MM).toBeLessThanOrEqual(22.01);
      expect(Number(h)).toBeGreaterThan(0);
    }
  });

  it("logo WEBP : converti en PNG pour le PDF ; conversion impossible : pas de logo, pas d'erreur", async () => {
    const webp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38]);
    const res = async () => new Response(webp, { status: 200, headers: { "content-type": "image/webp" } });
    let seen: Uint8Array | null = null;
    expect(await loadLogoForPdf("https://x.test/l.webp", res, async (b) => { seen = b; return PNG; })).toBe(PNG);
    expect(seen).not.toBeNull();
    expect(await loadLogoForPdf("https://x.test/l.webp", res, async () => { throw new Error("canvas"); })).toBeNull();
    expect(await loadLogoForPdf("https://x.test/l.webp", res, async () => null)).toBeNull();
  });
});
