import type { SupabaseClient } from "@supabase/supabase-js";
import { addDays } from "./posts";

export type Db = SupabaseClient;

/** Part d'un pilier (en pourcentage) : entier entre 0 et 100. Une valeur hors limites est ramenée à la limite, avec un message. */
export function clampPct(raw: number | string): { value: number; message: string | null } {
  const n = typeof raw === "number" ? raw : Number(String(raw).trim().replace(",", "."));
  if (!Number.isFinite(n)) return { value: 0, message: null };
  const rounded = Math.round(n);
  if (rounded > 100) return { value: 100, message: "Une part ne peut pas dépasser 100 % : elle a été ramenée à 100 %." };
  if (rounded < 0) return { value: 0, message: "Une part ne peut pas être négative : elle a été ramenée à 0 %." };
  return { value: rounded, message: null };
}

function isDate(s: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));
}

function dayDiff(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

/**
 * Numéro de semaine d'une semaine ajoutée à la main : la semaine 1 commence au début de la période, chaque semaine dure 7 jours.
 * Refus (avec message) : date absente ou mal formée, semaine avant la période, semaine déjà présente.
 */
export function weekFromDate(periodStart: string, startDate: string, existingWeeks: number[]): { ok: true; week: number } | { ok: false; error: string } {
  const d = startDate.trim();
  if (!d) return { ok: false, error: "Indiquez la date de début de la semaine." };
  if (!isDate(d) || !isDate(periodStart)) return { ok: false, error: "La date de début n'est pas valide." };
  const diff = dayDiff(periodStart, d);
  if (diff < 0) return { ok: false, error: `Cette semaine commence avant le début de la période (${periodStart}).` };
  const week = Math.floor(diff / 7) + 1;
  if (existingWeeks.includes(week)) return { ok: false, error: `La semaine ${week} existe déjà : choisissez une autre date.` };
  return { ok: true, week };
}

/** Dernier jour de la semaine `week` d'une période qui commence à `periodStart`. */
export function weekEnd(periodStart: string, week: number): string {
  return addDays(periodStart, week * 7 - 1);
}

/** Ajoute un pilier à la main (sans IA). La part est bornée entre 0 et 100 ; `message` le dit quand elle a été ramenée. */
export async function createPillar<T = Record<string, unknown>>(
  db: Db,
  brandId: string,
  name: string,
  pct: number,
  columns = "*",
): Promise<{ ok: true; pillar: T; message: string | null } | { ok: false; error: string }> {
  const c = clampPct(pct);
  const { data, error } = await db
    .from("content_pillars")
    .insert({ brand_profile_id: brandId, name: name.trim() || "Nouveau pilier", description: "", examples: [], pct: c.value, status: "hypothese" })
    .select(columns)
    .single();
  if (error || !data) return { ok: false, error: error?.code === "42501" ? "Ajouter un pilier demande un palier payant." : "Le pilier n'a pas pu être ajouté." };
  return { ok: true, pillar: data as T, message: c.message };
}

type WeekLine = { id: string; period_start: string | null; period_end: string | null };

/**
 * Ajoute une semaine à la main à une ligne éditoriale. Le numéro de semaine vient de la date (la semaine 1 commence au début de la période) ;
 * la fin de période est prolongée si la semaine la dépasse. Rien n'est enregistré si la date est refusée.
 */
export async function createWeek<T = Record<string, unknown> & { week_number: number | null }>(
  db: Db,
  line: WeekLine,
  existingWeeks: number[],
  startDate: string,
  theme: string,
  columns = "*",
): Promise<
  | { ok: true; entry: T; newPeriodEnd: string | null; note: string | null; warning: string | null }
  | { ok: false; error: string }
> {
  const start = line.period_start ?? new Date().toISOString().slice(0, 10);
  const r = weekFromDate(start, startDate, existingWeeks);
  if (!r.ok) return r;
  const { data, error } = await db
    .from("editorial_entries")
    .insert({ editorial_line_id: line.id, week_number: r.week, position: r.week, theme: theme.trim() || `Semaine ${r.week}`, status: "a_venir" })
    .select(columns)
    .single();
  if (error || !data) return { ok: false, error: error?.code === "42501" ? "Ajouter une semaine demande un palier payant." : "La semaine n'a pas pu être ajoutée." };
  const weekStart = addDays(start, (r.week - 1) * 7);
  const note = startDate.trim() === weekStart ? null : `La date ${startDate.trim()} tombe dans la semaine ${r.week}, qui commence le ${weekStart} : c'est cette semaine qui est ajoutée.`;
  const end = weekEnd(start, r.week);
  let newPeriodEnd: string | null = null;
  let warning: string | null = null;
  if (!line.period_end || end > line.period_end) {
    const { error: e2 } = await db.from("editorial_lines").update({ period_end: end }).eq("id", line.id);
    if (e2) warning = "La semaine est enregistrée, mais la fin de la période n'a pas pu être prolongée : elle peut ne pas apparaître dans tout le calendrier.";
    else newPeriodEnd = end;
  }
  return { ok: true, entry: data as T, newPeriodEnd, note, warning };
}
