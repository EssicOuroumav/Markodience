import { addDays } from "./posts";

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
