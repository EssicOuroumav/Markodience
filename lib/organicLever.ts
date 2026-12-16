/** Levier de la stratégie organique, avec réseau, fréquence, échéance et indicateur visé (rangés dans la fiche, sans migration). */
export const FREQUENCIES = ["once", "daily", "weekly", "monthly"] as const;
export type Frequency = (typeof FREQUENCIES)[number];
export const FREQ_LABEL: Record<Frequency, string> = { once: "Une fois", daily: "Chaque jour", weekly: "Chaque semaine", monthly: "Chaque mois" };

/** Indicateurs du rapport mensuel qu'un levier peut viser (lien indicatif, aucun calcul d'effet). */
export const KPI_CHOICES = ["Portée", "Engagement", "Nouveaux abonnés", "Publications faites"] as const;

/** Choix de « Indicateur visé » : les indicateurs de la marque (« Mes indicateurs »), sinon les 4 de base. */
export function kpiOptions(names: string[] | null, leverKpis: string[] = []): string[] {
  const uniq = (xs: string[]) => [...new Set(xs.map((n) => n.trim()).filter(Boolean))];
  // Lecture impossible : les 4 de base plus les indicateurs déjà visés, pour qu'aucun levier ne bascule à tort sur « Autre ».
  if (names === null) return uniq([...KPI_CHOICES, ...leverKpis]);
  const clean = uniq(names);
  return clean.length ? clean : [...KPI_CHOICES];
}

type Db = { from(table: string): any }; // eslint-disable-line @typescript-eslint/no-explicit-any

/** Noms des indicateurs de la marque, dans l'ordre ; null si la lecture échoue. */
export async function loadKpiNames(db: Db, brandId: string): Promise<string[] | null> {
  try {
    const { data, error } = await db.from("kpi_definitions").select("name").eq("brand_profile_id", brandId).order("position");
    return error || !data ? null : (data as { name: string }[]).map((k) => k.name);
  } catch {
    return null;
  }
}

/** Champs ajoutés facultatifs : un levier ancien (titre, pourquoi, action) reste valable. */
export type Lever = { title: string; why: string; action: string; network?: string; frequency?: Frequency; due?: string; kpi?: string; last_done?: string };
export type FullLever = Required<Omit<Lever, "last_done">> & { last_done?: string };

const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));

/**
 * Fréquence écrite en toutes lettres (« 3 fois par semaine », « chaque jour », « mensuel ») ; null si le texte n'est pas
 * seulement une fréquence. Sert aux leviers importés, dont la fréquence a été rangée dans « Pourquoi ».
 */
export function frequencyFromText(text: string): Exclude<Frequency, "once"> | null {
  const t = text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim().replace(/[.!]+$/, "");
  if (!t || t.length > 40) return null;
  const shape = /^((\d+|une|deux|trois|quatre|cinq|six|sept)\s*(x|fois)\s*(par|\/)\s*|chaque\s+|tous\s+les\s+|toutes\s+les\s+|1\s*\/\s*)?(jour|jours|semaine|semaines|mois|quotidien(ne)?|hebdomadaire|hebdo|mensuel(le)?|journalier(e)?)$/;
  const m = t.match(shape);
  if (!m) return null;
  const unit = m[5];
  if (/^(jour|jours|quotidien|quotidienne|journalier|journaliere)$/.test(unit)) return "daily";
  if (/^(semaine|semaines|hebdomadaire|hebdo)$/.test(unit)) return "weekly";
  return "monthly";
}

/**
 * Lit un levier enregistré, importé ou ancien : valeurs inconnues ramenées au défaut.
 * keepOnce : levier déjà coché comme action ponctuelle ; on ne le convertit pas, pour ne pas perdre sa coche.
 */
export function normalizeLever(raw: unknown, keepOnce = false): FullLever {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const chosen = (FREQUENCIES as readonly string[]).includes(o.frequency as string) ? (o.frequency as Frequency) : null;
  // Levier importé sans fréquence : si « Pourquoi » ne contient qu'une fréquence, on la remet à sa place.
  const fromWhy = chosen || keepOnce ? null : frequencyFromText(str(o.why, 260));
  const frequency: Frequency = chosen ?? fromWhy ?? "once";
  const due = str(o.due, 10);
  const last = str(o.last_done, 10);
  const lever: FullLever = {
    title: str(o.title, 60),
    why: fromWhy ? "" : str(o.why, 260),
    action: str(o.action, 200),
    network: str(o.network, 40),
    frequency,
    due: frequency === "once" && isDate(due) ? due : "",
    kpi: str(o.kpi, 80),
  };
  if (isDate(last)) lever.last_done = last;
  return lever;
}

/** Date du jour au format AAAA-MM-JJ, à l'heure locale. */
export function todayIso(d: Date = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Clé de la période d'une date : le jour, le lundi de la semaine, ou le mois. */
function periodKey(freq: Frequency, iso: string): string {
  if (freq === "monthly") return iso.slice(0, 7);
  if (freq === "weekly") {
    const d = new Date(`${iso}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
    return d.toISOString().slice(0, 10);
  }
  return iso;
}

/** Action faite : case cochée pour une action ponctuelle, ou cochée pendant la période en cours pour une action répétée. */
export function isLeverDone(l: Lever, index: number, done: number[], today: string): boolean {
  const freq = l.frequency ?? "once";
  if (freq === "once") return done.includes(index);
  // Date du jour pas encore lue (premier affichage) : rien n'est compté comme fait pour la période.
  if (!today || !l.last_done) return false;
  return periodKey(freq, l.last_done) === periodKey(freq, today);
}

/** Coche ou décoche une action ; une action répétée garde la date où elle a été faite. */
export function toggleLever<T extends Lever>(levers: T[], done: number[], index: number, today: string): { levers: (T & { last_done?: string })[]; done: number[] } {
  const l = levers[index];
  if (!l) return { levers, done };
  if ((l.frequency ?? "once") === "once") {
    return { levers, done: done.includes(index) ? done.filter((x) => x !== index) : [...done, index].sort((a, b) => a - b) };
  }
  const next: T & { last_done?: string } = { ...l };
  if (isLeverDone(l, index, done, today)) delete next.last_done;
  else next.last_done = today;
  return { levers: levers.map((x, i) => (i === index ? next : x)), done };
}

export function doneLabel(freq: Frequency): string {
  return { once: "Action faite", daily: "Fait aujourd'hui", weekly: "Fait cette semaine", monthly: "Fait ce mois-ci" }[freq];
}

export function doneCount(levers: Lever[], done: number[], today: string): number {
  return levers.filter((l, i) => isLeverDone(l, i, done, today)).length;
}

/** Action ponctuelle non faite dont l'échéance est passée. */
export function isLate(l: Lever, index: number, done: number[], today: string): boolean {
  return (l.frequency ?? "once") === "once" && !!l.due && l.due < today && !done.includes(index);
}

/** Change la fréquence d'un levier : l'ancienne case cochée et la date faite sont oubliées, l'échéance n'est gardée que pour « Une fois ». */
export function changeFrequency<T extends Lever>(levers: T[], done: number[], index: number, frequency: Frequency): { levers: T[]; done: number[] } {
  const l = levers[index];
  if (!l || (l.frequency ?? "once") === frequency) return { levers, done };
  const next: T = { ...l, frequency, due: frequency === "once" ? l.due ?? "" : "" };
  delete next.last_done;
  return { levers: levers.map((x, i) => (i === index ? next : x)), done: done.filter((d) => d !== index) };
}

/** Levier écrit à l'import : fréquence reconnue à sa place ; non reconnue, son texte est gardé dans « Pourquoi ». */
export function importedLever(o: { name: string; action: string; frequency: string; network: string; kpi: string; why: string }): FullLever {
  const freq = frequencyFromText(o.frequency);
  const extra = !freq && o.frequency.trim() ? `Fréquence : ${o.frequency.trim()}` : "";
  const why = [o.why.trim(), extra].filter(Boolean).join(" · ").slice(0, 260);
  return normalizeLever({ title: o.name, why, action: o.action, frequency: freq ?? "once", network: o.network, kpi: o.kpi });
}
