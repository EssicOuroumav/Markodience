/** Rapport du mois : une seule saisie, qui alimente « Mes indicateurs » (kpi_values) et le rapport mensuel (kpi_reports). */
import { EMPTY_KPI, kpiData, monthLabel, type KpiData } from "./kpi";
import { parseNumber } from "./performance";

type Def = { id: string; metric?: string | null; name: string };
type Existing = { definition_id: string; value: number };
type Input = { defs: Def[]; inputs: Record<string, string>; existing: Existing[]; postsPlanned: string; best: string; notes: string; previous?: unknown };

const BASE = ["reach", "engagement", "new_followers", "posts_done"] as const;
const count = (n: number) => Math.max(0, Math.round(n));

export function buildSubmission({ defs, inputs, existing, postsPlanned, best, notes, previous }: Input): { error: string } | { values: Existing[]; data: KpiData } {
  const values: Existing[] = [];
  for (const d of defs) {
    const raw = inputs[d.id] ?? "";
    const n = parseNumber(raw);
    if (n === undefined || (n !== null && n < 0)) return { error: `« ${d.name} » : saisissez un nombre positif (exemple : 1 200 ou 3,5).` };
    if (n !== null) values.push({ definition_id: d.id, value: n });
  }
  const planned = parseNumber(postsPlanned);
  if (planned === undefined || (planned !== null && planned < 0)) return { error: "Publications prévues : saisissez un nombre positif." };
  // Point de départ : le rapport déjà envoyé (rien n'est remis à 0), puis les chiffres connus des indicateurs.
  const prev = kpiData.safeParse(previous);
  const base = prev.success ? prev.data : EMPTY_KPI;
  const valueOf = (id: string) => values.find((v) => v.definition_id === id)?.value ?? existing.find((v) => v.definition_id === id)?.value ?? null;
  const data: KpiData = { ...base, custom: { ...base.custom }, posts_planned: planned === null ? base.posts_planned : count(planned), best_content: best.trim().slice(0, 1000), notes: notes.trim().slice(0, 2000) };
  for (const d of defs) {
    const v = d.metric ? valueOf(d.id) : null;
    if (!d.metric || v === null) continue;
    if ((BASE as readonly string[]).includes(d.metric)) data[d.metric as (typeof BASE)[number]] = count(v);
    else if (/^c_[a-z0-9_]{1,30}$/.test(d.metric)) data.custom[d.metric] = count(v);
  }
  return { values, data };
}

export const REPORT_SAVED_EVENT = "markodience:kpi-report-saved";

type Db = { from(table: string): any }; // eslint-disable-line @typescript-eslint/no-explicit-any
type SavedValue = { id: string; definition_id: string; month: string; value: number };
type SavedReport = { id: string; month: string; data: unknown; submitted_at: string | null; deadline: string | null };

/** Enregistre les valeurs puis le rapport. En cas d'échec : un message, et ce qui a déjà été écrit. */
export async function sendMonthReport(db: Db, args: { brandId: string; month: string; values: Existing[]; data: KpiData; submittedAt: string; deadline: string }): Promise<{ values: SavedValue[]; report: SavedReport | null; error: string | null }> {
  let saved: SavedValue[] = [];
  if (args.values.length) {
    const rows = args.values.map((v) => ({ ...v, brand_profile_id: args.brandId, month: args.month }));
    const { data, error } = await db.from("kpi_values").upsert(rows, { onConflict: "definition_id,month" }).select("id, definition_id, month, value");
    if (error || !data) return { values: [], report: null, error: "Le rapport n'a pas pu être enregistré : vos chiffres sont gardés, réessayez." };
    saved = (data as SavedValue[]).map((v) => ({ ...v, value: Number(v.value) }));
  }
  const row = { brand_profile_id: args.brandId, month: args.month, data: args.data, submitted_at: args.submittedAt, deadline: args.deadline };
  const { data: rep, error } = await db.from("kpi_reports").upsert(row, { onConflict: "brand_profile_id,month" }).select("id, month, data, submitted_at, deadline").single();
  if (error || !rep) return { values: saved, report: null, error: "Les chiffres sont enregistrés, mais le rapport n'a pas pu être marqué comme envoyé. Réessayez." };
  return { values: saved, report: rep as SavedReport, error: null };
}

export const REPORT_DELETED_EVENT = "markodience:kpi-report-deleted";

/** Texte de confirmation, qui nomme le mois. */
export const confirmDeleteText = (month: string) => `Supprimer le rapport de ${monthLabel(month).toLowerCase()} et les chiffres de ce mois ? Cette action est définitive.`;

/**
 * Supprime le rapport d'un mois, puis ses chiffres. Ordre imposé : la base refuse la suppression du rapport au palier
 * gratuit mais pas celle des chiffres, et des chiffres supprimés seuls seraient recréés depuis le rapport à l'ouverture suivante.
 * `ask` : confirmation (annulée : rien n'est supprimé, error null).
 */
export async function deleteMonthReport(
  db: Db,
  brandId: string,
  month: string,
  ask: (text: string) => boolean = () => true,
): Promise<{ ok: true; warning: string | null } | { ok: false; error: string | null }> {
  if (!ask(confirmDeleteText(month))) return { ok: false, error: null };
  const label = monthLabel(month).toLowerCase();
  const { data, error } = await db.from("kpi_reports").delete().eq("brand_profile_id", brandId).eq("month", month).select("id");
  if (error || !Array.isArray(data) || data.length === 0)
    return { ok: false, error: `Le rapport de ${label} n'a pas été supprimé (accès refusé ou erreur). Rien n'a été effacé.` };
  const { error: e2 } = await db.from("kpi_values").delete().eq("brand_profile_id", brandId).eq("month", month).select("id");
  if (e2) return { ok: true, warning: `Le rapport de ${label} est supprimé, mais les chiffres de ce mois n'ont pas pu être supprimés. Réessayez depuis la page Performance ou prévenez le support.` };
  return { ok: true, warning: null };
}

/** Détail de l'événement de suppression : valuesDeleted faux si les chiffres sont restés en base. */
export type ReportDeleted = { month: string; valuesDeleted: boolean };
export const reportDeletedDetail = (month: string, res: { warning: string | null }): ReportDeleted => ({ month, valuesDeleted: res.warning === null });

/**
 * État de l'écran après suppression : le rapport du mois est retiré ; ses chiffres aussi, sauf s'ils sont restés en base
 * (l'écran ne doit pas contredire la base). Le reste est intact.
 */
export function afterReportDeleted<R extends { month: string }, V extends { month: string }>(s: { reports?: R[]; values?: V[] }, d: ReportDeleted) {
  return {
    reports: (s.reports ?? []).filter((r) => r.month !== d.month),
    values: d.valuesDeleted ? (s.values ?? []).filter((v) => v.month !== d.month) : (s.values ?? []),
  };
}

/** Ouvrir un mois dans « Rapport du mois » depuis « Rapports envoyés ». */
export const REPORT_OPEN_EVENT = "markodience:kpi-report-open";

/** Mois proposés dans « Rapport du mois » : les mois récents, plus tout mois déjà envoyé, du plus récent au plus ancien. */
/** Mois sélectionné après la suppression du rapport `gone` : un mois ancien sorti de la liste ramène au mois en cours. */
export function monthAfterDelete(current: string, gone: string, recent: string[]): string {
  return current === gone && !recent.includes(gone) ? recent[0] : current;
}

/** Faut-il prévenir avant d'ouvrir un autre mois ? Oui si des chiffres saisis n'ont pas été envoyés. */
export const unsentInputs = (inputs: Record<string, string>, current: string, target: string) => target !== current && Object.values(inputs).some((v) => v.trim() !== "");

export function monthOptions(recent: string[], reports: { month: string }[]): string[] {
  return [...new Set([...recent, ...reports.map((r) => r.month)])].sort((a, b) => b.localeCompare(a));
}

/** « Publications prévues » déjà enregistrées dans le rapport du mois (0 compris), ou null s'il n'y en a pas. */
export function plannedSaved(data: unknown): number | null {
  const v = data && typeof data === "object" ? (data as Record<string, unknown>).posts_planned : undefined;
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}
