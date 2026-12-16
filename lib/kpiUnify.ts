/** Fusion des rapports mensuels et de « Mes indicateurs » : indicateurs de base, indicateurs des objectifs, reprise des chiffres déjà saisis. */
export const BASE_METRICS = [
  { metric: "reach", name: "Portée" },
  { metric: "engagement", name: "Engagement" },
  { metric: "new_followers", name: "Nouveaux abonnés" },
  { metric: "posts_done", name: "Publications faites" },
] as const;

type DefLite = { id: string; metric: string | null };
type ValLite = { definition_id: string; month: string };
type ReportLite = { month: string; data: unknown };
type Custom = { key: string; label: string; unit: string };
export type NewDef = { metric: string; name: string; unit: string; position: number };
export type NewValue = { definition_id: string; month: string; value: number };

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null);

/** Ce qu'il manque : indicateurs à créer, valeurs à recopier depuis les rapports (jamais par-dessus une valeur existante). */
export function planSync(defs: DefLite[], values: ValLite[], reports: ReportLite[], custom: Custom[]): { defs: NewDef[]; values: NewValue[] } {
  const have = new Set(defs.map((d) => d.metric).filter(Boolean));
  const wanted: Omit<NewDef, "position">[] = [
    ...BASE_METRICS.map((m) => ({ metric: m.metric as string, name: m.name as string, unit: "" })),
    ...custom.filter((c) => /^c_[a-z0-9_]{1,30}$/.test(c.key)).map((c) => ({ metric: c.key, name: c.label.slice(0, 120) || c.key, unit: c.unit.slice(0, 20) })),
  ];
  let pos = defs.length;
  const newDefs = wanted.filter((w) => !have.has(w.metric)).map((w) => ({ ...w, position: pos++ }));
  const taken = new Set(values.map((v) => `${v.definition_id}|${v.month}`));
  const newValues: NewValue[] = [];
  for (const d of defs) {
    if (!d.metric) continue;
    for (const r of reports) {
      const data = (r.data && typeof r.data === "object" ? r.data : {}) as Record<string, unknown>;
      const raw = d.metric.startsWith("c_") ? (data.custom as Record<string, unknown> | undefined)?.[d.metric] : data[d.metric];
      const value = num(raw);
      if (value === null || taken.has(`${d.id}|${r.month}`)) continue;
      newValues.push({ definition_id: d.id, month: r.month, value });
    }
  }
  return { defs: newDefs, values: newValues };
}

type Db = { from(table: string): any }; // eslint-disable-line @typescript-eslint/no-explicit-any

/** Crée les indicateurs manquants puis recopie les chiffres. Rend false (sans rien casser) si la colonne manque ou si une écriture échoue. */
export async function syncIndicators(db: Db, brandId: string, reports: ReportLite[], custom: Custom[]): Promise<boolean> {
  try {
    const first = await db.from("kpi_definitions").select("id, metric").eq("brand_profile_id", brandId);
    if (first.error) return false;
    let defs = (first.data ?? []) as DefLite[];
    const plan1 = planSync(defs, [], [], custom);
    if (plan1.defs.length) {
      const ins = await db.from("kpi_definitions").insert(plan1.defs.map((d) => ({ ...d, brand_profile_id: brandId }))).select("id, metric");
      if (ins.error) {
        // Un autre chargement les a peut-être créés au même moment : on relit avant d'abandonner.
        const again = await db.from("kpi_definitions").select("id, metric").eq("brand_profile_id", brandId);
        if (again.error) return false;
        defs = (again.data ?? []) as DefLite[];
        if (planSync(defs, [], [], custom).defs.length) return false;
      } else defs = [...defs, ...((ins.data ?? []) as DefLite[])];
    }
    const vals = await db.from("kpi_values").select("definition_id, month").eq("brand_profile_id", brandId);
    if (vals.error) return false;
    const plan2 = planSync(defs, (vals.data ?? []) as ValLite[], reports, custom);
    if (plan2.values.length) {
      const insV = await db.from("kpi_values").insert(plan2.values.map((v) => ({ ...v, brand_profile_id: brandId })));
      if (insV.error) return false;
    }
    return true;
  } catch {
    return false;
  }
}
