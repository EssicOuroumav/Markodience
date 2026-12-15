import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { MAX_BYTES, MAX_POSTS, validatePlanImport } from "./planImport";

const exemple = readFileSync(join(process.cwd(), "docs", "exemple-import-plan.json"), "utf8");
const base = () => JSON.parse(exemple) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

function erreurs(plan: unknown): { path: string; message: string }[] {
  const r = validatePlanImport(JSON.stringify(plan));
  expect(r.ok).toBe(false);
  return r.ok ? [] : r.errors;
}

describe("validatePlanImport : le fichier exemple", () => {
  it("est accepté et donne le nombre exact de piliers, de réseaux et de publications qu'il contient", () => {
    const brut = base();
    const r = validatePlanImport(exemple);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const posts = brut.reseaux.reduce((n: number, x: any) => n + x.semaines.reduce((m: number, s: any) => m + s.publications.length, 0), 0); // eslint-disable-line @typescript-eslint/no-explicit-any
    expect(r.rows.counts).toEqual({ pillars: brut.piliers.length, networks: brut.reseaux.length, weeks: r.rows.lines.reduce((n, l) => n + l.entries.length, 0), posts });
    expect(r.rows.pillars).toHaveLength(brut.piliers.length);
    expect(r.rows.lines).toHaveLength(brut.reseaux.length);
    expect(r.rows.lines.reduce((n, l) => n + l.posts.length, 0)).toBe(posts);
    expect(r.rows.counts.pillars).toBeGreaterThanOrEqual(3);
    expect(r.rows.counts.posts).toBeGreaterThanOrEqual(6);
  });

  it("produit des lignes prêtes à écrire : numéro de semaine, début et fin de période, pilier et date de chaque publication", () => {
    const r = validatePlanImport(exemple);
    if (!r.ok) throw new Error("exemple refusé");
    const ligne = r.rows.lines[0];
    expect(ligne.period_start <= ligne.period_end).toBe(true);
    expect(ligne.entries[0].week_number).toBe(1);
    expect(ligne.posts.every((p) => /^\d{4}-\d{2}-\d{2}$/.test(p.scheduled_date) && p.pillar.length > 0)).toBe(true);
  });

  it("n'écrit rien : le contrôle est une fonction pure qui ne reçoit aucun accès à la base", () => {
    expect(validatePlanImport.length).toBeLessThanOrEqual(1);
    expect(readFileSync(join(process.cwd(), "lib", "planImport.ts"), "utf8")).not.toMatch(/supabase|from\("/);
  });
});

describe("validatePlanImport : refus nommant le champ et la valeur", () => {
  it("refuse une publication qui cite un pilier absent de la liste", () => {
    const p = base();
    p.reseaux[0].semaines[0].publications[0].pilier = "Inconnu";
    const e = erreurs(p);
    expect(e[0].path).toBe("reseaux[0].semaines[0].publications[0].pilier");
    expect(e[0].message).toContain("Inconnu");
  });

  it("refuse une date au format 31/02/2027", () => {
    const p = base();
    p.reseaux[0].semaines[0].publications[0].date = "31/02/2027";
    const e = erreurs(p);
    expect(e.some((x) => x.path === "reseaux[0].semaines[0].publications[0].date" && x.message.includes("31/02/2027"))).toBe(true);
  });

  it("refuse une date qui n'existe pas au calendrier (2027-02-31)", () => {
    const p = base();
    p.reseaux[0].semaines[0].debut = "2027-02-31";
    expect(erreurs(p).some((x) => x.path === "reseaux[0].semaines[0].debut")).toBe(true);
  });

  it("refuse un total de parts de piliers différent de 100", () => {
    const p = base();
    p.piliers[0].part += 5;
    const e = erreurs(p);
    expect(e.some((x) => x.path === "piliers" && /100/.test(x.message))).toBe(true);
  });

  it("refuse un fichier qui n'est pas du JSON", () => {
    const r = validatePlanImport("{ pas du json");
    expect(r.ok).toBe(false);
    expect(!r.ok && r.errors[0].message).toMatch(/JSON/);
  });

  it("refuse un fichier de plus de 2 Mo", () => {
    const r = validatePlanImport(" ".repeat(MAX_BYTES + 1));
    expect(r.ok).toBe(false);
    expect(!r.ok && r.errors[0].message).toMatch(/2 Mo/);
  });

  it("refuse plus de 2000 publications", () => {
    const p = base();
    const modele = p.reseaux[0].semaines[0].publications[0];
    p.reseaux[0].semaines[0].publications = Array.from({ length: MAX_POSTS + 1 }, () => ({ ...modele }));
    const e = erreurs(p);
    expect(e.some((x) => /2000/.test(x.message))).toBe(true);
  });

  it("refuse deux réseaux du même nom et deux semaines qui commencent le même jour", () => {
    const p = base();
    p.reseaux.push({ ...p.reseaux[0] });
    expect(erreurs(p).some((x) => /existe déjà|deux fois/.test(x.message))).toBe(true);
    const q = base();
    q.reseaux[0].semaines.push({ ...q.reseaux[0].semaines[0] });
    expect(erreurs(q).some((x) => /semaine/.test(x.message))).toBe(true);
  });

  it("accepte une fiche réseau sans règles ou avec une seule règle, et un plan sans leviers ni indicateurs", () => {
    const p = base();
    p.reseaux[0].regles = [{ titre: "Une règle", texte: "Un texte" }];
    delete p.leviers_organiques;
    delete p.indicateurs;
    delete p.marque;
    expect(validatePlanImport(JSON.stringify(p)).ok).toBe(true);
  });

  it("refuse deux semaines qui se chevauchent (début à moins de 7 jours d'écart d'un multiple de 7)", () => {
    const p = base();
    p.reseaux[0].semaines[1].debut = "2027-03-05";
    p.reseaux[0].semaines[1].publications = [];
    const e = erreurs(p);
    expect(e.some((x) => x.path === "reseaux[0].semaines[1].debut" && x.message.includes("2027-03-05"))).toBe(true);
  });

  it("compte les semaines depuis le fichier brut, pas depuis le résultat", () => {
    const brut = base();
    const r = validatePlanImport(exemple);
    if (!r.ok) throw new Error("exemple refusé");
    const semaines = brut.reseaux.reduce((n: number, x: any) => n + x.semaines.length, 0); // eslint-disable-line @typescript-eslint/no-explicit-any
    expect(r.rows.counts.weeks).toBe(semaines);
    expect(r.rows.lines[0].entries.map((e) => e.week_number)).toEqual([1, 2]);
  });
});
