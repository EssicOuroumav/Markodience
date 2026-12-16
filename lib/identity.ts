import { z } from "zod";

/** Fondations de la marque : ce que dit une organisation d'elle-même, au-delà du positionnement. */
export const foundationsSchema = z.object({
  mission: z.string().min(1).max(600),
  vision: z.string().max(600).default(""),
  values: z.array(z.object({ name: z.string().min(1).max(60), description: z.string().max(400).default("") })).min(1).max(6),
  promise: z.string().max(400).default(""),
  slogan: z.string().max(160).default(""),
  key_message: z.string().max(400).default(""),
});
export type Foundations = z.infer<typeof foundationsSchema>;

/** Charte graphique : les règles qu'on remet à un graphiste, un stagiaire ou un partenaire. */
export const visualGuideSchema = z.object({
  typography: z.object({
    heading: z.object({ font: z.string().min(1).max(60), usage: z.string().max(300).default("") }),
    body: z.object({ font: z.string().min(1).max(60), usage: z.string().max(300).default("") }),
  }),
  logo_rules: z.array(z.string().min(1).max(300)).min(1).max(8),
  imagery_style: z.string().min(1).max(800),
});
export type VisualGuide = z.infer<typeof visualGuideSchema>;

/** Ce que renvoie la génération complémentaire (identités créées avant l'ajout de ces champs). */
export const identityExtendOutput = z.object({ foundations: foundationsSchema, visual_guide: visualGuideSchema });
export type IdentityExtendOutput = z.infer<typeof identityExtendOutput>;

/** Lecture tolérante : renvoie null si la donnée stockée n'a pas la forme attendue. */
export function parseFoundations(v: unknown): Foundations | null {
  const r = foundationsSchema.safeParse(v);
  if (r.success) return { ...r.data, values: r.data.values.filter((x) => x.name.trim()) };
  // Fondations écrites à la main, en cours (mission vide, aucune valeur) : lues telles quelles, null seulement si tout est vide.
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const t = (x: unknown, max: number) => (typeof x === "string" ? x.slice(0, max) : "");
  const values = Array.isArray(o.values)
    ? o.values.map((x) => ({ name: t((x as Record<string, unknown>)?.name, 60), description: t((x as Record<string, unknown>)?.description, 400) })).filter((x) => x.name.trim()).slice(0, 6)
    : [];
  const f: Foundations = { mission: t(o.mission, 600), vision: t(o.vision, 600), values, promise: t(o.promise, 400), slogan: t(o.slogan, 160), key_message: t(o.key_message, 400) };
  const blank = values.length === 0 && [f.mission, f.vision, f.promise, f.slogan, f.key_message].every((x) => !x.trim());
  return blank ? null : f;
}
export function parseVisualGuide(v: unknown): VisualGuide | null {
  const r = visualGuideSchema.safeParse(v);
  return r.success ? r.data : null;
}

/** Textes des fondations affichés dans l'ordre d'un guide de marque. */
export const FOUNDATION_FIELDS = [
  { key: "mission", label: "Mission", hint: "Pourquoi la marque existe, ce qu'elle fait pour son public." },
  { key: "vision", label: "Vision", hint: "Ce que la marque veut voir changer ou devenir à long terme." },
  { key: "promise", label: "Promesse", hint: "Ce que le public peut compter recevoir, à chaque fois." },
  { key: "slogan", label: "Slogan", hint: "La phrase courte que le public retient." },
  { key: "key_message", label: "Message clé", hint: "L'idée à retrouver dans chaque publication." },
] as const;
