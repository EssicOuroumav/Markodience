import type { Db } from "./manualEntry";

/** Édition à la main de la stratégie organique et des fiches réseau (sans IA). Fonctions pures + écritures dans brand_strategy. */

import { normalizeLever, type Lever } from "./organicLever";

export type { Lever };
export type Rule = { label: string; text: string };
export type NetworkPatch = Partial<{ frequency: string; format: string; best_hours: string; rules: Rule[] }>;

type State = { levers: Lever[]; done: number[] };

/** Nombre maximal de leviers : au-delà, l'écran de lecture refuserait la liste. */
export const MAX_LEVERS = 40;

export function addLever(levers: Lever[], done: number[], lever: Lever): State & { refused?: string } {
  if (levers.length >= MAX_LEVERS) return { levers, done, refused: `Vous avez déjà ${MAX_LEVERS} leviers : supprimez-en un avant d'en ajouter.` };
  return { levers: [...levers, lever], done };
}

/** Dernier garde-fou avant écriture : un titre ou une action vide ferait rejeter toute la liste à la relecture. */
export function sanitizeLevers(levers: Lever[]): Lever[] {
  return levers.slice(0, MAX_LEVERS).map((l) => {
    const n = normalizeLever(l);
    return { ...n, title: n.title.trim() || "Levier", action: n.action.trim() || "À préciser" };
  });
}

export function updateLever(levers: Lever[], index: number, patch: Partial<Lever>): Lever[] {
  return levers.map((l, i) => (i === index ? { ...l, ...patch } : l));
}

/** Supprime un levier : les cases cochées suivent leurs leviers (celle du levier supprimé disparaît). */
export function removeLever(levers: Lever[], done: number[], index: number): State {
  return {
    levers: levers.filter((_, i) => i !== index),
    done: done.filter((d) => d !== index).map((d) => (d > index ? d - 1 : d)).sort((a, b) => a - b),
  };
}

/** Déplace un levier d'un cran (dir = -1 vers le haut, +1 vers le bas) ; les cases cochées suivent. */
export function moveLever(levers: Lever[], done: number[], index: number, dir: -1 | 1): State {
  const to = index + dir;
  if (to < 0 || to >= levers.length) return { levers, done };
  const next = [...levers];
  [next[index], next[to]] = [next[to], next[index]];
  const swap = (d: number) => (d === index ? to : d === to ? index : d);
  return { levers: next, done: done.map(swap).sort((a, b) => a - b) };
}

const refus = (code: string | undefined, what: string) =>
  ({ ok: false as const, error: code === "42501" ? `${what} demande un palier payant.` : `${what} n'a pas pu être enregistré.` });

/** Enregistre les leviers et les cases cochées ; crée la ligne de stratégie d'une marque qui n'a pas de plan. */
export async function saveOrganic(db: Db, brandId: string, levers: Lever[], done: number[]): Promise<{ ok: true } | { ok: false; error: string }> {
  const { error } = await db.from("brand_strategy").upsert({ brand_profile_id: brandId, organic: { levers: sanitizeLevers(levers) }, organic_done: done }, { onConflict: "brand_profile_id" });
  return error ? refus(error.code, "La stratégie organique") : { ok: true };
}

/** Modifie la fréquence, le format, l'heure ou les règles d'un réseau ; crée la fiche d'un réseau créé à la main. Les autres réseaux et champs sont conservés. */
export async function updateNetworkProfile(db: Db, brandId: string, channel: string, patch: NetworkPatch): Promise<{ ok: true } | { ok: false; error: string }> {
  const { data: cur } = await db.from("brand_strategy").select("networks").eq("brand_profile_id", brandId).maybeSingle();
  const networks = { ...(((cur as { networks?: Record<string, Record<string, unknown>> } | null)?.networks) ?? {}) };
  const entry = networks[channel] ?? {};
  const old = (entry.profile ?? {}) as Record<string, unknown>;
  networks[channel] = {
    ...entry,
    profile: {
      headline: channel,
      lead: "",
      frequency: "",
      format: "",
      best_hours: "",
      rules_title: "Règles",
      rules: [],
      method: "",
      ...old,
      network: channel,
      ...patch,
    },
  };
  const { error } = await db.from("brand_strategy").upsert({ brand_profile_id: brandId, networks }, { onConflict: "brand_profile_id" });
  return error ? refus(error.code, "La fiche du réseau") : { ok: true };
}
