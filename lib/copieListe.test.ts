import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { copyPostText, postCopyText } from "./posts";

const read = (f: string) => readFileSync(join(process.cwd(), f), "utf8");
const post = { caption: "Nouvelle collection", call_to_action: "Écrivez-nous", hashtags: "#civart #abidjan" };

describe("copier le texte depuis la liste du calendrier", () => {
  it("copie le même texte que le panneau d'une publication", async () => {
    let copied = "";
    const r = await copyPostText(post, { writeText: async (t: string) => { copied = t; } });
    expect(r).toBe("copied");
    expect(copied).toBe(postCopyText(post));
    expect(copied).toContain("Nouvelle collection");
    expect(copied).toContain("Écrivez-nous");
    expect(copied).toContain("#civart");
  });

  it("publication sans légende : rien n'est copié", async () => {
    let called = false;
    const r = await copyPostText({ caption: "  ", call_to_action: "", hashtags: "" }, { writeText: async () => { called = true; } });
    expect(r).toBe("empty");
    expect(called).toBe(false);
  });

  it("presse-papiers indisponible ou refusé : pas de plantage, résultat « error »", async () => {
    expect(await copyPostText(post, undefined)).toBe("error");
    expect(await copyPostText(post, { writeText: async () => { throw new Error("refus"); } })).toBe("error");
  });

  it("la vue Liste a un bouton Copier le texte par ligne, qui n'ouvre pas la publication", () => {
    const src = read("components/CalendarTab.tsx");
    const list = src.slice(src.indexOf('view === "liste"'));
    expect(list).toMatch(/<CopyTextButton post=\{p\}/);
    const btn = read("components/calendar/CopyTextButton.tsx");
    expect(btn).toMatch(/stopPropagation\(\)/);
    expect(btn).toMatch(/Copier le texte/);
    expect(btn).toMatch(/Copié/);
    expect(btn).toMatch(/Copie impossible/);
    expect(btn).toMatch(/disabled=\{!post\.caption\?\.trim\(\)\}/);
    expect(btn).toMatch(/setTimeout\([^,]+,\s*2000\)/);
  });

  it("l'export ne promet plus Meta Business Suite", () => {
    const src = read("components/CalendarTab.tsx") + read("lib/calendarExport.ts");
    expect(src).not.toMatch(/Meta Business Suite/);
    expect(read("components/CalendarTab.tsx")).toContain('<span className="caption block">Excel, Google Sheets</span>'); // Buffer retiré ensuite (non vérifié) : voir exportExcel.test.ts
  });
});
