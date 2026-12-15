/** Évolution d'un indicateur entre le dernier mois saisi et le mois juste avant. */

export type Trend =
  | { kind: "empty" }
  | { kind: "no_previous"; current: number; month: string }
  | { kind: "trend"; current: number; previous: number; delta: number; pct: number | null; month: string };

export function previousMonth(month: string): string {
  const [y, m] = month.slice(0, 7).split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 2, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-01`;
}

const round = (n: number, digits: number) => Math.round(n * 10 ** digits) / 10 ** digits;

export function monthTrend(values: { month: string; value: number }[]): Trend {
  if (values.length === 0) return { kind: "empty" };
  const sorted = [...values].sort((a, b) => a.month.localeCompare(b.month));
  const last = sorted[sorted.length - 1];
  const prevKey = previousMonth(last.month);
  const prev = sorted.find((x) => x.month.slice(0, 7) === prevKey.slice(0, 7));
  if (!prev) return { kind: "no_previous", current: last.value, month: last.month };
  const delta = round(last.value - prev.value, 2);
  const pct = prev.value === 0 ? null : round(((last.value - prev.value) / Math.abs(prev.value)) * 100, 1);
  return { kind: "trend", current: last.value, previous: prev.value, delta, pct, month: last.month };
}

const fr = (n: number) => String(n).replace(".", ",");
const signed = (n: number) => (n < 0 ? `-${fr(Math.abs(n))}` : `+${fr(n)}`);

export function trendText(t: Trend): string {
  if (t.kind === "empty") return "aucune valeur";
  if (t.kind === "no_previous") return "pas de mois précédent";
  if (t.pct === null) return `${signed(t.delta)} (pourcentage impossible : mois précédent à 0)`;
  return `${signed(t.delta)} (${t.pct === 0 ? "0" : signed(t.pct)} %)`;
}

/** La « cause trouvée » d'un indicateur est rangée parmi ses actions, avec ce préfixe (aucune nouvelle table). */
export const CAUSE_PREFIX = "Cause trouvée : ";

export function causeOf<A extends { id: string; definition_id: string | null; title: string }>(actions: A[], definitionId: string): (A & { text: string }) | null {
  const a = actions.find((x) => x.definition_id === definitionId && x.title.startsWith(CAUSE_PREFIX));
  return a ? { ...a, text: a.title.slice(CAUSE_PREFIX.length) } : null;
}
