import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { priceFor } from "./plans";

/** Le mot « siège » ne doit plus apparaître dans un texte affiché : on parle de « licence ». Les commentaires et les noms internes (seats) sont conservés. */
function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (n === "node_modules" || n === ".next") return [];
    if (statSync(p).isDirectory()) return files(p);
    return /\.(ts|tsx)$/.test(n) && !/\.test\.tsx?$/.test(n) ? [p] : [];
  });
}

function sansCommentaires(ligne: string): string {
  const t = ligne.trim();
  if (t.startsWith("//") || t.startsWith("*") || t.startsWith("/*")) return "";
  return ligne.replace(/\s\/\/\s.*$/, "");
}

describe("vocabulaire : plus de « siège » dans les textes affichés", () => {
  it("aucun texte de app, components ou lib ne contient « siège »", () => {
    const trouves: string[] = [];
    for (const dir of ["app", "components", "lib"]) {
      for (const f of files(join(process.cwd(), dir))) {
        readFileSync(f, "utf8")
          .split("\n")
          .forEach((l, i) => {
            if (/si[eè]ges?/i.test(sansCommentaires(l))) trouves.push(`${f.replace(process.cwd() + "/", "")}:${i + 1}`);
          });
      }
    }
    expect(trouves).toEqual([]);
  });

  it("les prix ne changent pas : 2 licences Agence = 36 000, Pro = 12 000", () => {
    expect(priceFor("agence", 2)).toBe(36000);
    expect(priceFor("pro")).toBe(12000);
  });
});
