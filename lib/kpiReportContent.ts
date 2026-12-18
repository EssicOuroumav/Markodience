/** Contenu du rapport PDF du client : tous les indicateurs de « Mes indicateurs » et les actions correctives en cours. */
import { CAUSE_PREFIX } from "./kpiTrend";
import { KPI_STATE_LABEL, formatValue, kpiState, progress, type KpiDirection } from "./performance";

type Def = { id: string; name: string; unit: string; baseline: number | null; target: number | null; alert_threshold: number | null; direction: KpiDirection };
type Val = { definition_id: string; month: string; value: number };
type Act = { definition_id: string | null; title: string; owner: string; due_date: string | null; status: string };
export type ReportRow = { name: string; value: string; evolution: string; target: string; progress: string; alert: boolean; state: string };
export type ReportContent = { rows: ReportRow[]; actions: { title: string; owner: string; due: string }[]; hasTargets: boolean; hasAlerts: boolean };

const prevMonth = (m: string) => {
  const [y, mo] = m.split("-").map(Number);
  return mo === 1 ? `${y - 1}-12-01` : `${y}-${String(mo - 1).padStart(2, "0")}-01`;
};
const frDate = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

export function kpiReportContent(defs: Def[], values: Val[], actions: Act[], month: string): ReportContent {
  const at = (id: string, m: string) => values.find((v) => v.definition_id === id && v.month === m)?.value ?? null;
  const rows = defs.map((d): ReportRow => {
    const v = at(d.id, month);
    const before = at(d.id, prevMonth(month));
    const evolution = v === null ? "—" : before === null ? "nouveau" : before === 0 ? (v === 0 ? "0 %" : "nouveau") : `${v >= before ? "+" : ""}${Math.round(((v - before) / Math.abs(before)) * 100)} %`;
    const p = progress(d, v);
    const st = kpiState(d, v);
    return {
      name: d.unit ? `${d.name} (${d.unit})` : d.name,
      value: formatValue(v),
      evolution,
      target: d.target === null ? "—" : formatValue(d.target),
      progress: p === null ? "—" : `${Math.round(p * 100)} %`,
      alert: st === "alerte",
      // Même état que la page ; « Alerte » en court pour tenir dans la colonne.
      state: st === "alerte" ? "Alerte" : KPI_STATE_LABEL[st],
    };
  });
  const open = actions.filter((a) => a.status !== "fait" && !a.title.startsWith(CAUSE_PREFIX)).map((a) => ({ title: a.title, owner: a.owner, due: a.due_date ? frDate(a.due_date) : "" }));
  return { rows, actions: open, hasTargets: defs.some((d) => d.target !== null), hasAlerts: defs.some((d) => d.alert_threshold !== null) };
}

type Db = { from(table: string): any }; // eslint-disable-line @typescript-eslint/no-explicit-any

/**
 * Lit indicateurs, valeurs et actions ouvertes d'une marque. null seulement si la marque n'a aucun indicateur (ancien tableau).
 * Une lecture qui échoue lève une erreur : on ne remet jamais au client un PDF incomplet sans le dire.
 */
export async function loadKpiReportContent(db: Db, brandId: string, month: string): Promise<ReportContent | null> {
    const [d, v, a] = await Promise.all([
      db.from("kpi_definitions").select("id, name, unit, baseline, target, alert_threshold, direction").eq("brand_profile_id", brandId).order("position"),
      db.from("kpi_values").select("definition_id, month, value").eq("brand_profile_id", brandId).in("month", [prevMonth(month), month]),
      db.from("kpi_actions").select("definition_id, title, owner, due_date, status").eq("brand_profile_id", brandId).neq("status", "fait").order("created_at", { ascending: false }).limit(150),
    ]);
    if (d.error || v.error || a.error) throw new Error("Lecture des indicateurs impossible");
    if (!d.data?.length) return null;
    const num = (x: unknown) => (x === null || x === undefined ? null : Number(x));
    const defs = (d.data as Def[]).map((x) => ({ ...x, baseline: num(x.baseline), target: num(x.target), alert_threshold: num(x.alert_threshold) }));
    const vals = ((v.data ?? []) as Val[]).map((x) => ({ ...x, value: Number(x.value) }));
    return kpiReportContent(defs, vals, (a.data ?? []) as Act[], month);
}
