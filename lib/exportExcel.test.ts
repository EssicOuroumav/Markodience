import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { postsToCsv, postsToIcs } from "./calendarExport";

const read = (f: string) => readFileSync(join(process.cwd(), f), "utf8");
const post = (o: Record<string, string>) => ({ id: "1", status: "brouillon", ...o });

describe("export tableur pour Excel en français", () => {
  it("UTF-8 avec marque, colonnes séparées par des points-virgules, sans ligne sep= (qui ferait perdre les accents)", () => {
    const csv = postsToCsv([post({ scheduled_date: "2027-03-01", channel: "Facebook", caption: "Été" })]);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    const lines = csv.slice(1).split("\r\n");
    expect(lines[0]).toBe("date;réseau;pilier;format;idée;accroche;légende;statut");
    expect(lines[1].startsWith("2027-03-01;Facebook;")).toBe(true);
    expect(csv).not.toMatch(/sep=/);
  });

  it("une cellule avec point-virgule, virgule, guillemet ou retour à la ligne reste dans sa cellule", () => {
    const csv = postsToCsv([post({ caption: 'A; B, "C"\nD' })]);
    expect(csv).toContain('"A; B, ""C""\nD"');
    const plain = postsToCsv([post({ caption: "Sans souci" })]);
    expect(plain).toContain(";Sans souci;");
  });

  it("l'interface annonce Excel et Google Sheets, sans Buffer ni Meta", () => {
    const ui = read("components/CalendarTab.tsx");
    expect(ui).toContain('<span className="caption block">Excel, Google Sheets</span>');
    expect(ui).not.toMatch(/Buffer|Meta Business Suite/);
    expect(read("lib/calendarExport.ts")).not.toMatch(/Buffer/);
  });

  it("l'agenda (ICS) ne change pas", () => {
    const ics = postsToIcs([post({ scheduled_date: "2027-03-01", channel: "Facebook", caption: "Été" })], "Civ'Art");
    expect(ics).toMatch(/^BEGIN:VCALENDAR\r\n/);
    expect(ics).toContain("DTSTART;VALUE=DATE:20270301");
  });
});
