import { z } from "zod";
import { addDays } from "./posts";
import { ROLES } from "./plan/schemas";

/**
 * Import d'un plan écrit hors de l'application (par une IA de conversation ou à la main).
 * Fonction pure : le fichier est contrôlé, jamais écrit en base. Le résultat est soit des lignes prêtes à écrire
 * (mêmes tables que le plan construit par l'IA), soit la liste des erreurs, chacune nommant le champ et la valeur reçue.
 * Format : voir docs/exemple-import-plan.json (version 1).
 */

export const MAX_BYTES = 2 * 1024 * 1024;
export const MAX_POSTS = 2000;

export type ImportError = { path: string; message: string };

const isRealDate = (s: string): boolean => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
};
const date = z.string({ error: "doit être une date au format AAAA-MM-JJ" }).refine(isRealDate, { error: "doit être une date réelle au format AAAA-MM-JJ (exemple : 2027-03-01)" });
const txt = (max: number) => z.string({ error: "doit être un texte" }).trim().min(1, { error: "ne peut pas être vide" }).max(max, { error: `ne peut pas dépasser ${max} caractères` });
const opt = (max: number) => z.string().trim().max(max, { error: `ne peut pas dépasser ${max} caractères` }).optional();

const publication = z.object({
  date,
  pilier: txt(80),
  format: txt(80),
  idee: txt(600),
  accroche: txt(300),
  legende: opt(2500),
});
const semaine = z.object({ debut: date, theme: txt(200), publications: z.array(publication).default([]) });
const reseau = z.object({
  nom: txt(40),
  frequence: opt(160),
  format_prioritaire: opt(200),
  heures: opt(160),
  regles: z.array(z.object({ titre: txt(80), texte: txt(400) })).max(12).optional(),
  semaine_type: z.array(z.object({ jour: txt(20), pilier: txt(80), format: txt(80), idee: txt(600), accroche: txt(300) })).max(21).optional(),
  series: z.array(z.object({ nom: txt(80), jours: z.array(txt(20)).max(7).optional(), description: txt(400) })).max(12).optional(),
  semaines: z.array(semaine).default([]),
});
const pilier = z.object({
  nom: txt(80),
  part: z.number({ error: "doit être un nombre" }).int({ error: "doit être un nombre entier" }).min(0, { error: "doit être entre 0 et 100" }).max(100, { error: "doit être entre 0 et 100" }),
  role: z.enum(ROLES, { error: `doit être l'une de ces valeurs : ${ROLES.join(", ")}` }).optional(),
  description: opt(400),
  exemples: z.array(txt(80)).max(12).optional(),
});

export const planImportSchema = z.object({
  version: z.literal(1, { error: "doit valoir 1" }),
  marque: z
    .object({
      nom: opt(80),
      secteur: opt(80),
      mission: opt(800),
      slogan: opt(160),
      ton: z.object({ faire: z.array(txt(200)).max(12).default([]), eviter: z.array(txt(200)).max(12).default([]) }).optional(),
    })
    .optional(),
  piliers: z.array(pilier).min(1, { error: "au moins un pilier est nécessaire" }).max(12),
  reseaux: z.array(reseau).max(10).default([]),
  leviers_organiques: z.array(z.object({ nom: txt(80), action: txt(400), frequence: opt(80), reseau: opt(40), indicateur: opt(80), pourquoi: opt(260) })).max(40).optional(),
  indicateurs: z.array(z.object({ nom: txt(80), unite: opt(20), objectif: z.number().optional() })).max(40).optional(),
});
export type PlanImport = z.infer<typeof planImportSchema>;

export type ImportRows = {
  brand: { name: string | null; sector: string | null; mission: string | null; slogan: string | null; tone: { do_list: string[]; dont_list: string[] } } | null;
  pillars: { name: string; description: string; examples: string[]; pct: number; role: string | null }[];
  lines: {
    channel: string;
    period_start: string;
    period_end: string;
    rules: { label: string; text: string }[];
    week_template: { day: string; pillar: string; format: string; idea: string; hook: string }[];
    series: { name: string; days: string[]; description: string }[];
    entries: { week_number: number; position: number; theme: string; content_type: string; format: string; frequency: string; suggested_time: string; status: string; validation_status: string; phase: string; campaign: string | null }[];
    posts: { week_number: number; channel: string; scheduled_date: string; idea: string; hook: string; caption: string; pillar: string; format: string }[];
  }[];
  organic: { name: string; action: string; frequency: string; network: string; kpi: string; why: string }[];
  kpis: { name: string; unit: string; target: number | null }[];
  counts: { pillars: number; networks: number; weeks: number; posts: number };
};

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();
const days = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

function pathOf(p: PropertyKey[]): string {
  return p.reduce<string>((acc, k) => (typeof k === "number" ? `${acc}[${k}]` : acc ? `${acc}.${String(k)}` : String(k)), "");
}
function valueAt(obj: unknown, p: PropertyKey[]): unknown {
  return p.reduce<unknown>((o, k) => (o && typeof o === "object" ? (o as Record<PropertyKey, unknown>)[k] : undefined), obj);
}
const show = (v: unknown): string => (typeof v === "string" ? `« ${v.length > 60 ? v.slice(0, 57) + "…" : v} »` : JSON.stringify(v) ?? "absent");

export function validatePlanImport(input: string | unknown): { ok: true; rows: ImportRows } | { ok: false; errors: ImportError[] } {
  let raw: unknown = input;
  if (typeof input === "string") {
    if (new TextEncoder().encode(input).length > MAX_BYTES) return { ok: false, errors: [{ path: "fichier", message: "Le fichier dépasse 2 Mo : il est refusé." }] };
    try {
      raw = JSON.parse(input);
    } catch {
      return { ok: false, errors: [{ path: "fichier", message: "Le fichier n'est pas un JSON valide (vérifiez les virgules et les guillemets)." }] };
    }
  }
  const parsed = planImportSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      errors: parsed.error.issues.map((i) => {
        const v = valueAt(raw, i.path);
        return { path: pathOf(i.path) || "fichier", message: `${i.message} (valeur reçue : ${show(v)})` };
      }),
    };
  }
  const plan = parsed.data;
  const errors: ImportError[] = [];

  const total = plan.piliers.reduce((n, p) => n + p.part, 0);
  if (total !== 100) errors.push({ path: "piliers", message: `Le total des parts des piliers doit faire 100 (valeur reçue : ${total}).` });
  const pillarNames = new Map<string, string>();
  plan.piliers.forEach((p, i) => {
    if (pillarNames.has(norm(p.nom))) errors.push({ path: `piliers[${i}].nom`, message: `Ce pilier existe déjà dans la liste (valeur reçue : ${show(p.nom)}).` });
    pillarNames.set(norm(p.nom), p.nom);
  });

  const postCount = plan.reseaux.reduce((n, r) => n + r.semaines.reduce((m, s) => m + s.publications.length, 0), 0);
  if (postCount > MAX_POSTS) errors.push({ path: "reseaux", message: `Le fichier contient ${postCount} publications : le maximum est ${MAX_POSTS}.` });

  const networkNames = new Set<string>();
  plan.reseaux.forEach((r, ri) => {
    if (networkNames.has(norm(r.nom))) errors.push({ path: `reseaux[${ri}].nom`, message: `Ce réseau existe déjà dans le fichier (valeur reçue : ${show(r.nom)}).` });
    networkNames.add(norm(r.nom));
    const starts = new Set<string>();
    const first = r.semaines.map((s) => s.debut).sort()[0];
    r.semaines.forEach((s, si) => {
      if (first && days(first, s.debut) % 7 !== 0) {
        errors.push({ path: `reseaux[${ri}].semaines[${si}].debut`, message: `Les semaines doivent commencer à 7 jours d'écart (ou un multiple de 7) de la première, ${first} (valeur reçue : ${show(s.debut)}).` });
      }
      if (starts.has(s.debut)) errors.push({ path: `reseaux[${ri}].semaines[${si}].debut`, message: `Deux semaines commencent le même jour (valeur reçue : ${show(s.debut)}).` });
      starts.add(s.debut);
      s.publications.forEach((p, pi) => {
        const base = `reseaux[${ri}].semaines[${si}].publications[${pi}]`;
        if (!pillarNames.has(norm(p.pilier))) errors.push({ path: `${base}.pilier`, message: `Ce pilier n'est pas dans la liste des piliers (valeur reçue : ${show(p.pilier)}).` });
        const off = days(s.debut, p.date);
        if (off < 0 || off > 6) errors.push({ path: `${base}.date`, message: `La date doit tomber dans la semaine qui commence le ${s.debut} (valeur reçue : ${show(p.date)}).` });
      });
    });
    (r.semaine_type ?? []).forEach((t, ti) => {
      if (!pillarNames.has(norm(t.pilier))) errors.push({ path: `reseaux[${ri}].semaine_type[${ti}].pilier`, message: `Ce pilier n'est pas dans la liste des piliers (valeur reçue : ${show(t.pilier)}).` });
    });
  });
  if (errors.length) return { ok: false, errors };

  const lines: ImportRows["lines"] = plan.reseaux.map((r) => {
    const sorted = [...r.semaines].sort((a, b) => a.debut.localeCompare(b.debut));
    const start = sorted[0]?.debut ?? new Date().toISOString().slice(0, 10);
    const end = sorted.length ? addDays(sorted[sorted.length - 1].debut, 6) : addDays(start, 27);
    const weekOf = (d: string) => Math.floor(days(start, d) / 7) + 1;
    return {
      channel: r.nom,
      period_start: start,
      period_end: end,
      rules: (r.regles ?? []).map((x) => ({ label: x.titre, text: x.texte })),
      week_template: (r.semaine_type ?? []).map((t) => ({ day: t.jour, pillar: pillarNames.get(norm(t.pilier)) ?? t.pilier, format: t.format, idea: t.idee, hook: t.accroche })),
      series: (r.series ?? []).map((x) => ({ name: x.nom, days: x.jours ?? [], description: x.description })),
      entries: sorted.map((s) => ({
        week_number: weekOf(s.debut),
        position: weekOf(s.debut) - 1,
        theme: s.theme,
        content_type: "",
        format: [...new Set(s.publications.map((p) => p.format))].join(", ").slice(0, 120) || (r.format_prioritaire ?? "").slice(0, 120),
        frequency: r.frequence ?? "",
        suggested_time: r.heures ?? "",
        status: "a_venir",
        validation_status: "non_requis",
        phase: "evergreen",
        campaign: null,
      })),
      posts: sorted.flatMap((s) =>
        s.publications.map((p) => ({
          week_number: weekOf(s.debut),
          channel: r.nom,
          scheduled_date: p.date,
          idea: p.idee,
          hook: p.accroche,
          caption: p.legende ?? "",
          pillar: pillarNames.get(norm(p.pilier)) ?? p.pilier,
          format: p.format,
        })),
      ),
    };
  });

  const m = plan.marque;
  return {
    ok: true,
    rows: {
      brand: m ? { name: m.nom ?? null, sector: m.secteur ?? null, mission: m.mission ?? null, slogan: m.slogan ?? null, tone: { do_list: m.ton?.faire ?? [], dont_list: m.ton?.eviter ?? [] } } : null,
      pillars: plan.piliers.map((p) => ({ name: p.nom, description: p.description ?? "", examples: p.exemples ?? [], pct: p.part, role: p.role ?? null })),
      lines,
      organic: (plan.leviers_organiques ?? []).map((l) => ({ name: l.nom, action: l.action, frequency: l.frequence ?? "", network: l.reseau ?? "", kpi: l.indicateur ?? "", why: l.pourquoi ?? "" })),
      kpis: (plan.indicateurs ?? []).map((k) => ({ name: k.nom, unit: k.unite ?? "", target: k.objectif ?? null })),
      counts: { pillars: plan.piliers.length, networks: plan.reseaux.length, weeks: lines.reduce((n, l) => n + l.entries.length, 0), posts: lines.reduce((n, l) => n + l.posts.length, 0) },
    },
  };
}
