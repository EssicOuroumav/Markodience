/** Rapport du mois : une seule saisie, qui alimente « Mes indicateurs » (kpi_values) et le rapport mensuel (kpi_reports). */
import type { KpiData } from "./kpi";
import { parseNumber } from "./performance";

type Def = { id: string; metric?: string | null; name: string };
type Existing = { definition_id: string; value: number };
type Input = { defs: Def[]; inputs: Record<string, string>; existing: Existing[]; postsPlanned: string; best: string; notes: string };

const BASE = ["reach", "engagement", "new_followers", "posts_done"] as const;
const count = (n: number) => Math.max(0, Math.round(n));

export function buildSubmission({ defs, inputs, existing, postsPlanned, best, notes }: Input): { error: string } | { values: Existing[]; data: KpiData } {
  const values: Existing[] = [];
  for (const d of defs) {
    const raw = inputs[d.id] ?? "";
    const n = parseNumber(raw);
    if (n === undefined || (n !== null && n < 0)) return { error: `« ${d.name} » : saisissez un nombre positif (exemple : 1 200 ou 3,5).` };
    if (n !== null) values.push({ definition_id: d.id, value: n });
  }
  const planned = parseNumber(postsPlanned);
  if (planned === undefined || (planned !== null && planned < 0)) return { error: "Publications prévues : saisissez un nombre positif." };
  const valueOf = (id: string) => values.find((v) => v.definition_id === id)?.value ?? existing.find((v) => v.definition_id === id)?.value ?? 0;
  const data: KpiData = { reach: 0, engagement: 0, new_followers: 0, posts_done: 0, posts_planned: count(planned ?? 0), custom: {}, best_content: best.trim().slice(0, 1000), notes: notes.trim().slice(0, 2000) };
  for (const d of defs) {
    if (!d.metric) continue;
    if ((BASE as readonly string[]).includes(d.metric)) data[d.metric as (typeof BASE)[number]] = count(valueOf(d.id));
    else if (/^c_[a-z0-9_]{1,30}$/.test(d.metric)) data.custom[d.metric] = count(valueOf(d.id));
  }
  return { values, data };
}

export const REPORT_SAVED_EVENT = "markodience:kpi-report-saved";
