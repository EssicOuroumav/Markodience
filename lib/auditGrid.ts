import type { AuditOutput } from "./ai/schemas";
import { AUDIT_NETWORKS } from "./audit";
import type { Db } from "./manualEntry";

/** Grille d'audit à la main : 8 critères notés de 0 à 5, score sur 100, même format que l'audit par IA. */
export const AUDIT_CRITERIA = [
  { id: "profil", label: "Profil et logo", hint: "Photo de profil nette, logo lisible, nom cohérent avec la marque.",
    scale: { 0: "Pas de photo de profil, ou une image floue sans rapport avec la marque.", 3: "Logo présent mais coupé ou peu lisible en petit, ou nom différent de la marque.", 5: "Logo net et lisible même en petit, couverture soignée, nom identique partout." } },
  { id: "presentation", label: "Présentation", hint: "La bio dit en une phrase qui vous êtes, pour qui et où.",
    scale: { 0: "Bio vide, ou qui ne dit pas ce que fait la marque.", 3: "La bio dit ce que fait la marque, mais pas pour qui ni où.", 5: "En une phrase : ce que fait la marque, pour qui, où, et comment la joindre." } },
  { id: "cta", label: "Appel à l'action", hint: "Un lien ou un moyen de contact clair (WhatsApp, site, commande).",
    scale: { 0: "Aucun lien, aucun numéro, aucun bouton de contact.", 3: "Un moyen de contact existe mais il est caché, ou le lien ne marche pas.", 5: "Bouton ou lien visible tout de suite (WhatsApp, site, commande), qui fonctionne." } },
  { id: "regularite", label: "Régularité", hint: "Des publications chaque semaine, sans long silence.",
    scale: { 0: "Rien de publié depuis plus d'un mois.", 3: "Environ une publication par semaine, avec quelques trous.", 5: "Trois publications ou plus par semaine, sans trou sur les deux derniers mois." } },
  { id: "visuel", label: "Qualité visuelle", hint: "Images nettes, couleurs de la marque, mise en page soignée.",
    scale: { 0: "Images floues ou pixelisées, aucune couleur de la marque.", 3: "Images correctes, mais styles et couleurs différents d'une publication à l'autre.", 5: "Images nettes, couleurs et police de la marque sur presque chaque publication." } },
  { id: "ton", label: "Cohérence avec le ton", hint: "Les textes parlent comme la marque, partout pareil.",
    scale: { 0: "Textes absents, copiés ou pleins de fautes, sans voix reconnaissable.", 3: "Le ton est juste dans la moitié des textes environ, il change souvent.", 5: "On reconnaît la marque à sa façon d'écrire, dans chaque texte, sans fautes." } },
  { id: "reponses", label: "Réponses aux messages", hint: "Commentaires et messages reçoivent une réponse rapide.",
    scale: { 0: "Commentaires et questions restés sans réponse.", 3: "Une partie des messages reçoit une réponse, souvent après plus d'un jour.", 5: "Presque tous les commentaires et messages ont une réponse dans la journée." } },
  { id: "avis", label: "Preuves et avis", hint: "Témoignages, avis clients, résultats montrés.",
    scale: { 0: "Aucun avis, témoignage ni résultat montré.", 3: "Quelques avis ou témoignages, anciens ou difficiles à trouver.", 5: "Avis, témoignages ou résultats récents, mis en avant régulièrement." } },
] as const;

/** Texte au survol d'une note : le repère exact pour 0, 3 et 5, sinon les repères qui l'entourent. */
export function noteHint(c: { scale: { 0: string; 3: string; 5: string } }, n: number): string {
  if (n === 0 || n === 3 || n === 5) return `${n} : ${c.scale[n]}`;
  return n < 3 ? `${n} : entre 0 et 3` : `${n} : entre 3 et 5`;
}

export type GridNotes = Record<string, number>;

export function gridReport(network: string, notes: GridNotes): { ok: true; report: AuditOutput & { source: "grille"; notes: GridNotes } } | { ok: false; error: string } {
  if (!(AUDIT_NETWORKS as readonly string[]).includes(network)) return { ok: false, error: "Choisissez le réseau audité dans la liste." };
  const missing = AUDIT_CRITERIA.filter((c) => typeof notes[c.id] !== "number" || Number.isNaN(notes[c.id]));
  if (missing.length) return { ok: false, error: `Notez tous les critères : ${missing.map((c) => c.label).join(", ")}.` };
  const bad = AUDIT_CRITERIA.filter((c) => !Number.isInteger(notes[c.id]) || notes[c.id] < 0 || notes[c.id] > 5);
  if (bad.length) return { ok: false, error: `Chaque note va de 0 à 5, sans virgule : ${bad.map((c) => c.label).join(", ")}.` };

  const total = AUDIT_CRITERIA.reduce((n, c) => n + notes[c.id], 0);
  const score = Math.round((total / (AUDIT_CRITERIA.length * 5)) * 100);
  const sorted = [...AUDIT_CRITERIA].sort((a, b) => notes[a.id] - notes[b.id] || AUDIT_CRITERIA.indexOf(a) - AUDIT_CRITERIA.indexOf(b));
  const weak = sorted.filter((c) => notes[c.id] <= 3);
  const strong = AUDIT_CRITERIA.filter((c) => notes[c.id] >= 4);
  return {
    ok: true,
    report: {
      source: "grille",
      notes: Object.fromEntries(AUDIT_CRITERIA.map((c) => [c.id, notes[c.id]])),
      network,
      score,
      summary: `Grille remplie à la main pour ${network} : ${score} sur 100 (${total} points sur ${AUDIT_CRITERIA.length * 5}).`,
      strengths: strong.map((c) => ({ title: c.label, description: `Noté ${notes[c.id]} sur 5.` })),
      improvements: weak.map((c) => ({
        title: c.label,
        description: `Noté ${notes[c.id]} sur 5. ${c.hint}`,
        priority: notes[c.id] <= 1 ? ("eleve" as const) : notes[c.id] === 2 ? ("modere" as const) : ("faible" as const),
      })),
    },
  };
}

/** Enregistre la grille dans l'historique des audits (même table, même format que l'audit par IA). */
export async function saveGridAudit(db: Db, brandId: string, network: string, notes: GridNotes): Promise<{ ok: true; row: { id: string; created_at: string; report_data: unknown } } | { ok: false; error: string }> {
  const r = gridReport(network, notes);
  if (!r.ok) return r;
  const { data, error } = await db.from("audits").insert({ brand_profile_id: brandId, report_data: r.report, source_files: [] }).select("id, created_at, report_data").single();
  if (error || !data) return { ok: false, error: error?.code === "42501" ? "L'audit demande un palier payant." : "L'audit n'a pas pu être enregistré." };
  return { ok: true, row: data as { id: string; created_at: string; report_data: unknown } };
}
