import { weekEnd, type Db } from "./manualEntry";

/** Nombre de semaines pour une durée en mois (52 semaines pour 12 mois). */
export const weeksForMonths = (months: number) => Math.round((months * 52) / 12);

type Line = { id: string; period_start: string | null; period_end: string | null };
type Entry = { week_number: number | null; content_type?: string | null; format?: string | null; frequency?: string | null; suggested_time?: string | null };

/**
 * Prolonge une ligne éditoriale : ajoute des semaines vides à la suite de la dernière, en gardant son type de contenu,
 * son format, sa fréquence et son horaire. Thème vide, aucune publication créée, rien d'existant n'est modifié
 * sauf la fin de période. Toutes les semaines sont écrites en une fois : en cas d'échec, rien n'est créé.
 */
export async function extendLine<T = Record<string, unknown>>(
  db: Db,
  line: Line,
  entries: Entry[],
  months: number,
  columns = "*",
): Promise<{ ok: true; entries: T[]; periodEnd: string | null; warning: string | null } | { ok: false; error: string }> {
  const numbered = entries.filter((e): e is Entry & { week_number: number } => typeof e.week_number === "number");
  if (!numbered.length) return { ok: false, error: "Ajoutez d'abord une semaine à cette ligne : la prolongation part de la dernière semaine." };
  const last = numbered.reduce((a, b) => (b.week_number > a.week_number ? b : a));
  const count = weeksForMonths(Math.min(6, Math.max(1, Math.round(months))));
  const rows = Array.from({ length: count }, (_, i) => {
    const week = last.week_number + i + 1;
    return {
      editorial_line_id: line.id,
      week_number: week,
      position: week,
      theme: "",
      content_type: last.content_type ?? null,
      format: last.format ?? null,
      frequency: last.frequency ?? null,
      suggested_time: last.suggested_time ?? null,
      status: "a_venir",
    };
  });
  const { data, error } = await db.from("editorial_entries").insert(rows).select(columns);
  if (error || !data) return { ok: false, error: error?.code === "42501" ? "Prolonger la ligne demande un palier payant." : "La ligne n'a pas pu être prolongée. Réessayez." };
  const start = line.period_start ?? new Date().toISOString().slice(0, 10);
  const end = weekEnd(start, last.week_number + count);
  let periodEnd: string | null = null;
  let warning: string | null = null;
  if (!line.period_end || end > line.period_end) {
    const { error: e2 } = await db.from("editorial_lines").update({ period_end: end }).eq("id", line.id);
    if (e2) warning = "Les semaines sont ajoutées, mais la fin de la période n'a pas pu être avancée : elles peuvent ne pas apparaître dans tout le calendrier.";
    else periodEnd = end;
  }
  return { ok: true, entries: data as T[], periodEnd, warning };
}

/**
 * Prolonge plusieurs lignes (« tous les réseaux ») : chaque ligne est traitée seule ; une ligne refusée
 * n'empêche pas les autres et elle est nommée dans le résultat.
 */
export async function extendLines<T extends { editorial_line_id: string } = { editorial_line_id: string }>(
  db: Db,
  lines: (Line & { channel: string | null })[],
  entries: (Entry & { editorial_line_id: string })[],
  months: number,
  columns = "*",
): Promise<{ added: T[]; ends: Record<string, string>; done: string[]; failed: string[]; warnings: string[] }> {
  const out = { added: [] as T[], ends: {} as Record<string, string>, done: [] as string[], failed: [] as string[], warnings: [] as string[] };
  for (const l of lines) {
    const name = l.channel ?? "";
    const r = await extendLine<T>(db, l, entries.filter((e) => e.editorial_line_id === l.id), months, columns);
    if (!r.ok) { out.failed.push(`${name} : ${r.error}`); continue; }
    out.added.push(...r.entries);
    if (r.periodEnd) out.ends[l.id] = r.periodEnd;
    if (r.warning) out.warnings.push(`${name} : ${r.warning}`);
    out.done.push(name);
  }
  return out;
}
