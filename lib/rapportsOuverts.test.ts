import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

describe("« Rapports envoyés » ouvert par défaut", () => {
  const src = readFileSync(join(process.cwd(), "app/dashboard/kpi/page.tsx"), "utf8");
  it("le bloc est ouvert au chargement", () => {
    expect(src).toMatch(/<details open className="mt-8">\s*<summary[^>]*>Rapports envoyés \(export PDF\)<\/summary>/);
  });
  it("il reste repliable (un vrai <details> avec son titre cliquable)", () => {
    expect(src).toMatch(/<summary className="cursor-pointer[^"]*">Rapports envoyés/);
  });
});
