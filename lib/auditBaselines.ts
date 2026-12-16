/** Chiffres du mois dernier saisis pendant l'audit : ils deviennent le point de départ des indicateurs de base encore vides. */
import { BASE_METRICS } from "./kpiUnify";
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

/** N'écrase jamais un point de départ rempli. Sans effet (et sans erreur) si les indicateurs de base n'existent pas. */
export async function applyBaselines(db: Db, brandId: string, values: Baselines): Promise<void> {
  for (const m of BASE_METRICS) {
    const v = values[m.metric];
    if (v === undefined) continue;
    try {
      await db.from("kpi_definitions").update({ baseline: v }).eq("brand_profile_id", brandId).eq("metric", m.metric).is("baseline", null);
    } catch {
      // l'audit reste enregistré : le point de départ pourra être saisi dans Performance
    }
  }
}
