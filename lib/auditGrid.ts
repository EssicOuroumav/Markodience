import type { AuditOutput } from "./ai/schemas";
import { AUDIT_NETWORKS } from "./audit";
import type { Db } from "./manualEntry";

/** Grille d'audit à la main : 8 critères notés de 0 à 5, score sur 100, même format que l'audit par IA. */
export const AUDIT_CRITERIA = [
  { id: "profil", label: "Profil et logo", hint: "Photo de profil nette, logo lisible, nom cohérent avec la marque." },
  { id: "presentation", label: "Présentation", hint: "La bio dit en une phrase qui vous êtes, pour qui et où." },
  { id: "cta", label: "Appel à l'action", hint: "Un lien ou un moyen de contact clair (WhatsApp, site, commande)." },
  { id: "regularite", label: "Régularité", hint: "Des publications chaque semaine, sans long silence." },
  { id: "visuel", label: "Qualité visuelle", hint: "Images nettes, couleurs de la marque, mise en page soignée." },
  { id: "ton", label: "Cohérence avec le ton", hint: "Les textes parlent comme la marque, partout pareil." },
  { id: "reponses", label: "Réponses aux messages", hint: "Commentaires et messages reçoivent une réponse rapide." },
  { id: "avis", label: "Preuves et avis", hint: "Témoignages, avis clients, résultats montrés." },
] as const;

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
