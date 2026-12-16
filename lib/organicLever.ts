/** Levier de la stratégie organique, avec réseau, fréquence, échéance et indicateur visé (rangés dans la fiche, sans migration). */
export const FREQUENCIES = ["once", "daily", "weekly", "monthly"] as const;
export type Frequency = (typeof FREQUENCIES)[number];
export const FREQ_LABEL: Record<Frequency, string> = { once: "Une fois", daily: "Chaque jour", weekly: "Chaque semaine", monthly: "Chaque mois" };

/** Indicateurs du rapport mensuel qu'un levier peut viser (lien indicatif, aucun calcul d'effet). */
export const KPI_CHOICES = ["Portée", "Engagement", "Nouveaux abonnés", "Publications faites"] as const;

/** Champs ajoutés facultatifs : un levier ancien (titre, pourquoi, action) reste valable. */
export type Lever = { title: string; why: string; action: string; network?: string; frequency?: Frequency; due?: string; kpi?: string; last_done?: string };
export type FullLever = Required<Omit<Lever, "last_done">> & { last_done?: string };

const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));

/** Lit un levier enregistré, importé ou ancien : valeurs inconnues ramenées au défaut. */
export function normalizeLever(raw: unknown): FullLever {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const frequency = (FREQUENCIES as readonly string[]).includes(o.frequency as string) ? (o.frequency as Frequency) : "once";
  const due = str(o.due, 10);
  const last = str(o.last_done, 10);
  const lever: FullLever = {
    title: str(o.title, 60),
    why: str(o.why, 260),
    action: str(o.action, 200),
    network: str(o.network, 40),
    frequency,
    due: frequency === "once" && isDate(due) ? due : "",
    kpi: str(o.kpi, 80),
  };
  if (isDate(last)) lever.last_done = last;
  return lever;
}
