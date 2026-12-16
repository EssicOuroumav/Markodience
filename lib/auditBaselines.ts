/** Chiffres du mois dernier saisis pendant l'audit : ils deviennent le point de départ des indicateurs de base encore vides. */
import { BASE_METRICS, syncIndicators } from "./kpiUnify";
import { parseNumber } from "./performance";

export type BaselineInputs = Partial<Record<(typeof BASE_METRICS)[number]["metric"], string>>;
export type Baselines = Partial<Record<(typeof BASE_METRICS)[number]["metric"], number>>;

export function parseBaselines(inputs: BaselineInputs): { ok: true; values: Baselines } | { ok: false; error: string } {
  const values: Baselines = {};
  for (const m of BASE_METRICS) {
    const n = parseNumber(inputs[m.metric] ?? "");
    if (n === undefined || (n !== null && n < 0)) return { ok: false, error: `Chiffres du mois dernier, « ${m.name} » : saisissez un nombre positif ou laissez vide.` };
    if (n !== null) values[m.metric] = n;
  }
  return { ok: true, values };
}

type Db = { from(table: string): any }; // eslint-disable-line @typescript-eslint/no-explicit-any
type Ensure = (db: Db, brandId: string, reports: never[], custom: never[]) => Promise<boolean>;

/**
 * Crée d'abord les indicateurs de base s'ils n'existent pas encore (marque qui n'a jamais ouvert Performance),
 * puis remplit leur point de départ seulement s'il est vide. Rend ce qui a été appliqué et ce qui était déjà rempli.
 */
export async function applyBaselines(db: Db, brandId: string, values: Baselines, ensure: Ensure = syncIndicators): Promise<{ applied: string[]; kept: string[] }> {
  const out = { applied: [] as string[], kept: [] as string[] };
  const todo = BASE_METRICS.filter((m) => values[m.metric] !== undefined);
  if (!todo.length) return out;
  try {
    await ensure(db, brandId, [], []);
  } catch {
    // on tente quand même la mise à jour
  }
  for (const m of todo) {
    try {
      const { data, error } = await db.from("kpi_definitions").update({ baseline: values[m.metric] }).eq("brand_profile_id", brandId).eq("metric", m.metric).is("baseline", null).select("id");
      if (!error && Array.isArray(data) && data.length) out.applied.push(m.name);
      else out.kept.push(m.name);
    } catch {
      out.kept.push(m.name);
    }
  }
  return out;
}

/** Message affiché après l'audit. */
export function baselineNotice(r: { applied: string[]; kept: string[] }): string | null {
  const parts: string[] = [];
  if (r.applied.length) parts.push(`Point de départ enregistré dans Performance : ${r.applied.join(", ")}.`);
  if (r.kept.length) parts.push(`Non modifié (déjà rempli ou indisponible) : ${r.kept.join(", ")}.`);
  return parts.length ? parts.join(" ") : null;
}
