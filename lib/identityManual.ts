import type { Questionnaire } from "./ai/schemas";
import { parseFoundations, type Foundations } from "./identity";

/** Réponses du questionnaire Ma marque telles que saisies (champs éventuellement vides). */
export type Answers = {
  brand_name: string;
  sector: string;
  offer: string;
  segments: string[];
  problem: string;
  differentiation: string;
  personality: string[];
  goal: Questionnaire["goal"];
  channels: string[];
  avoid: string;
};

/** Réponses au chargement de la page : le brouillon enregistré, sinon des champs vides. */
export function initialAnswers(prev: Partial<Answers> | null | undefined, brandName: string, sector: string): Answers {
  return {
    brand_name: prev?.brand_name ?? brandName,
    sector: prev?.sector ?? sector,
    offer: prev?.offer ?? "",
    segments: prev?.segments?.length ? prev.segments : [""],
    problem: prev?.problem ?? "",
    differentiation: prev?.differentiation ?? "",
    personality: prev?.personality?.length === 3 ? prev.personality : ["", "", ""],
    goal: prev?.goal ?? "notoriete",
    channels: prev?.channels ?? [],
    avoid: prev?.avoid ?? "",
  };
}

/** Réponses nettoyées, prêtes à enregistrer ou à envoyer à l'IA. */
export function cleanAnswers(q: Answers): Answers {
  return {
    ...q,
    brand_name: q.brand_name.trim(),
    sector: q.sector.trim(),
    offer: q.offer.trim(),
    segments: q.segments.map((s) => s.trim()).filter(Boolean),
    problem: q.problem.trim(),
    differentiation: q.differentiation.trim(),
    personality: q.personality.map((s) => s.trim()),
    avoid: q.avoid.trim(),
  };
}

/** Mêmes questions obligatoires pour l'IA et pour la mise en place à la main. Rend le message à afficher, ou null. */
export function validateQuestionnaire(q: Answers): string | null {
  const c = cleanAnswers(q);
  if (!c.offer || !c.problem || !c.differentiation || c.segments.length === 0) return "Complétez les questions 3 à 6 (au moins un public visé).";
  if (c.personality.some((w) => !w)) return "Indiquez trois mots décrivant la personnalité de la marque.";
  if (c.channels.length === 0) return "Choisissez au moins un canal.";
  return null;
}

type UpsertClient = {
  from(table: string): { upsert(row: Record<string, unknown>, opts: { onConflict: string }): PromiseLike<{ error: unknown }> };
};

/** Garde les réponses en brouillon, sans toucher à l'identité déjà en place. */
export async function saveDraft(client: UpsertClient, brandId: string, q: Answers): Promise<"saved" | "error"> {
  const { error } = await client.from("brand_identity").upsert({ brand_profile_id: brandId, questionnaire: q }, { onConflict: "brand_profile_id" });
  return error ? "error" : "saved";
}

/** Enregistrement différé du brouillon : une seule sauvegarde après la dernière frappe, annulable. */
export function draftSaver(save: (q: Answers) => Promise<"saved" | "error">, onState: (s: "saving" | "saved" | "error") => void, delay = 800) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const cancel = () => { if (timer) clearTimeout(timer); timer = null; };
  return {
    schedule(q: Answers) {
      cancel();
      onState("saving");
      timer = setTimeout(() => {
        timer = null;
        save(q).then(onState, () => onState("error"));
      }, delay);
    },
    cancel,
  };
}

export const GOAL_LABELS: Record<Questionnaire["goal"], string> = {
  notoriete: "Notoriété",
  conversion: "Conversion",
  fidelisation: "Fidélisation",
  recrutement: "Recrutement",
};

/** Fiche Ma marque construite sans IA : les réponses sont recopiées à leur place, rien n'est inventé. */
export function buildManualIdentity(q: Answers) {
  const c = cleanAnswers(q);
  const offer = c.offer.replace(/[\s.]+$/, "");
  return {
    positioning: `${offer}. ${c.differentiation}`,
    target_segments: c.segments.map((s) => ({ name: s, description: s, need: c.problem })),
    marketing_objectives: [{ text: GOAL_LABELS[c.goal] }],
    questionnaire: c,
  };
}
export type ManualIdentity = ReturnType<typeof buildManualIdentity>;

/** Met en place la fiche sans IA. Rend la fiche, le message de validation à afficher, ou "error". */
export async function saveManualIdentity(client: UpsertClient, brandId: string, q: Answers): Promise<ManualIdentity | string> {
  const invalid = validateQuestionnaire(q);
  if (invalid) return invalid;
  const identity = buildManualIdentity(q);
  // Comme la génération par IA, la fiche remplace l'ancienne entièrement : pas de palette ni de fondations d'une fiche précédente.
  const { error } = await client.from("brand_identity").upsert({ brand_profile_id: brandId, ...identity, visual_palette: null, foundations: null, visual_guide: null }, { onConflict: "brand_profile_id" });
  return error ? "error" : identity;
}

const MAX_VALUES = 6;
const text = (v: unknown) => (typeof v === "string" ? v : "");

/** Lecture tolérante des fondations, y compris en cours d'écriture à la main (mission vide, aucune valeur). */
export function readFoundations(v: unknown): Foundations {
  const parsed = parseFoundations(v);
  if (parsed) return parsed;
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const values = Array.isArray(o.values)
    ? o.values.map((x) => ({ name: text((x as Record<string, unknown>)?.name), description: text((x as Record<string, unknown>)?.description) })).filter((x) => x.name.trim()).slice(0, MAX_VALUES)
    : [];
  return { mission: text(o.mission), vision: text(o.vision), values, promise: text(o.promise), slogan: text(o.slogan), key_message: text(o.key_message) };
}

/** Rien n'a encore été écrit : l'IA peut compléter sans rien effacer. */
export function isBlankFoundations(f: Foundations): boolean {
  return f.values.length === 0 && [f.mission, f.vision, f.promise, f.slogan, f.key_message].every((s) => !s.trim());
}

/** Ajoute une valeur à nommer (six au plus). */
export function addValue(f: Foundations): Foundations {
  return f.values.length >= MAX_VALUES ? f : { ...f, values: [...f.values, { name: "Nouvelle valeur", description: "" }] };
}
