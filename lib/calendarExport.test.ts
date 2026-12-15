import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { exportPosts, filterPosts, postsToCsv, postsToIcs, CSV_HEADER } from "./calendarExport";

type P = Parameters<typeof postsToCsv>[0][number];
const post = (o: Partial<P>): P => ({ id: "x", scheduled_date: "2027-03-01", channel: "Instagram", pillar: "Conseils", format: "Reel", idea: "Idée", hook: "Accroche", caption: "Légende", status: "brouillon", ...o });

/** Lecteur CSV simple (séparateur point-virgule, comme Excel en français ; guillemets doublés, retours à la ligne dans les cellules). */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ";") { row.push(cell); cell = ""; }
    else if (c === "\r" && text[i + 1] === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; i++; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

const three = [
  post({ id: "1", scheduled_date: "2027-03-01", caption: 'Bonjour, "amis"\nà demain' }),
  post({ id: "2", scheduled_date: "2027-03-04", channel: "Facebook", caption: "Deuxième" }),
  post({ id: "3", scheduled_date: "2027-03-05", caption: "Troisième" }),
];

describe("export CSV", () => {
  it("1 ligne d'en-tête + 3 lignes, textes relus à l'identique (virgule, guillemet, retour à la ligne)", () => {
    const csv = postsToCsv(three);
    const rows = parseCsv(csv.replace(/^﻿/, ""));
    expect(rows).toHaveLength(4);
    expect(rows[0]).toEqual([...CSV_HEADER]);
    expect(rows[1][6]).toBe('Bonjour, "amis"\nà demain');
    expect(rows[2][1]).toBe("Facebook");
  });
  it("colonnes : date, réseau, pilier, format, idée, accroche, légende, statut", () => {
    expect([...CSV_HEADER]).toEqual(["date", "réseau", "pilier", "format", "idée", "accroche", "légende", "statut"]);
    const rows = parseCsv(postsToCsv([post({})]).replace(/^﻿/, ""));
    expect(rows[1]).toEqual(["2027-03-01", "Instagram", "Conseils", "Reel", "Idée", "Accroche", "Légende", "Brouillon"]);
  });
  it("préfixe d'une apostrophe les cellules qui commencent par =, +, - ou @", () => {
    const rows = parseCsv(postsToCsv([post({ idea: "=SOMME(A1)", hook: "+33", caption: "-5 %", pillar: "@marque" })]).replace(/^﻿/, ""));
    expect(rows[1].slice(2, 7)).toEqual(["'@marque", "Reel", "'=SOMME(A1)", "'+33", "'-5 %"]);
  });
  it("encodé UTF-8 avec marque d'ordre des octets", () => {
    const csv = postsToCsv(three);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(new TextEncoder().encode(csv).slice(0, 3)).toEqual(new Uint8Array([0xef, 0xbb, 0xbf]));
  });
  it("cellules vides et publications sans date", () => {
    const rows = parseCsv(postsToCsv([post({ scheduled_date: null, pillar: null, caption: null })]).replace(/^﻿/, ""));
    expect(rows[1][0]).toBe("");
    expect(rows[1][2]).toBe("");
  });
});

describe("export ICS", () => {
  it("3 événements sur la journée entière, à la date de chaque publication", () => {
    const ics = postsToIcs(three, "Ma marque");
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(3);
    expect(ics).toContain("DTSTART;VALUE=DATE:20270301");
    expect(ics).toContain("DTEND;VALUE=DATE:20270302");
    expect(ics).toContain("DTSTART;VALUE=DATE:20270305");
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics.trimEnd().endsWith("END:VCALENDAR")).toBe(true);
  });
  it("échappe virgules, points-virgules et retours à la ligne ; ignore les publications sans date", () => {
    const ics = postsToIcs([post({ idea: "A, B; C", caption: "l1\nl2" }), post({ id: "9", scheduled_date: null })], "M");
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(1);
    expect(ics).toContain("A\\, B\\; C");
    expect(ics).toContain("l1\\nl2");
  });
  it("fin de mois et d'année : la journée suivante est juste", () => {
    expect(postsToIcs([post({ scheduled_date: "2027-12-31" })], "M")).toContain("DTEND;VALUE=DATE:20280101");
  });
});

describe("export : filtre et refus", () => {
  it("calendrier vide : refusé avec « Aucune publication à exporter »", () => {
    expect(exportPosts([], "csv", "M")).toEqual({ ok: false, error: "Aucune publication à exporter" });
  });
  it("filtre Instagram : seules les publications Instagram sont exportées", () => {
    const shown = filterPosts(three, { channel: "Instagram", status: "all", pillar: "" });
    expect(shown.map((p) => p.id)).toEqual(["1", "3"]);
    const r = exportPosts(shown, "csv", "M");
    if (!r.ok) throw new Error(r.error);
    const rows = parseCsv(r.content.replace(/^\uFEFF/, ""));
    expect(rows.slice(1).every((x) => x[1] === "Instagram")).toBe(true);
    expect(rows).toHaveLength(3);
  });
  it("agenda : publications toutes sans date refusées avec un message", () => {
    expect(exportPosts([post({ scheduled_date: null })], "ics", "M")).toMatchObject({ ok: false });
  });
  it("tabulation ou retour chariot en début de cellule : apostrophe aussi", () => {
    const rows = parseCsv(postsToCsv([post({ idea: "\t=1", hook: "\r=2" })]).replace(/^\uFEFF/, ""));
    expect(rows[1][4].startsWith("'")).toBe(true);
    expect(rows[1][5].startsWith("'")).toBe(true);
  });
  it("le bouton exporte les publications filtrées de l'écran", () => {
    const src = readFileSync(join(process.cwd(), "components", "CalendarTab.tsx"), "utf8");
    expect(src).toMatch(/exportPosts\(sorted|exportPosts\(filtered/);
    expect(src).toContain("Exporter");
  });
});
