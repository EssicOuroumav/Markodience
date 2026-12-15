import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildDocPdf } from "./assistantPdf";
import { buildKpiPdf } from "./kpiPdf";

/** Versions minimales corrigées (avis npm du 2026-12-15). Le fichier de verrouillage ne doit plus contenir de version vulnérable. */
const lock = JSON.parse(readFileSync(join(process.cwd(), "package-lock.json"), "utf8")) as {
  packages: Record<string, { version?: string }>;
};

function atLeast(version: string, min: string): boolean {
  const a = version.split(".").map((n) => parseInt(n, 10));
  const b = min.split(".").map((n) => parseInt(n, 10));
  for (let i = 0; i < 3; i++) {
    if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) > (b[i] ?? 0);
  }
  return true;
}

const MINIMA: Record<string, string> = {
  "node_modules/next": "16.4.5",
  "node_modules/dompurify": "3.4.19",
  "node_modules/vite": "8.3.3",
};

describe("dépendances : aucune version signalée par npm audit", () => {
  for (const [chemin, min] of Object.entries(MINIMA)) {
    it(`${chemin} est en version ${min} ou plus`, () => {
      const v = lock.packages[chemin]?.version;
      expect(v, `${chemin} absent du verrouillage`).toBeTruthy();
      expect(atLeast(v as string, min), `${chemin} en ${v}`).toBe(true);
    });
  }

  it("le verrouillage ne contient qu'une seule version de Next.js", () => {
    const versions = Object.entries(lock.packages)
      .filter(([k]) => k.endsWith("/node_modules/next") || k === "node_modules/next")
      .map(([, p]) => p.version);
    expect(versions.length).toBeGreaterThan(0);
    expect(new Set(versions).size).toBe(1);
  });

  it("l'export PDF d'un dossier stratégique produit un fichier non vide", () => {
    const doc = buildDocPdf({
      brandName: "Marque test",
      kind: "Dossier stratégique",
      title: "Dossier",
      summary: "Résumé",
      sections: [{ heading: "Section", body: "Texte du dossier. ".repeat(40) }],
      actions: ["Une action"],
    });
    expect(doc.output("arraybuffer").byteLength).toBeGreaterThan(2000);
  });

  it("l'export PDF d'un rapport d'indicateurs produit un fichier non vide", () => {
    const doc = buildKpiPdf({ brandName: "Marque test", month: "2026-10-01", data: { definitions: [], values: {} } as never });
    expect(doc.output("arraybuffer").byteLength).toBeGreaterThan(1000);
  });
});
