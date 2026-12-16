/** Rapport du mois : une seule saisie, qui alimente « Mes indicateurs » (kpi_values) et le rapport mensuel (kpi_reports). */
import { EMPTY_KPI, kpiData, type KpiData } from "./kpi";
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
