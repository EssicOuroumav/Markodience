/** Actions sur un audit enregistré : suppression (ligne et fichiers envoyés). */
type Db = { from(table: string): any; storage: { from(bucket: string): any } }; // eslint-disable-line @typescript-eslint/no-explicit-any
type Row = { id: string; created_at: string; report_data: unknown };

/**
 * Supprime d'abord la ligne (les droits par abonnement s'appliquent ici : une suppression refusée touche 0 ligne et ne lève
 * pas d'erreur, d'où la vérification de la ligne revenue), puis seulement ensuite les fichiers du dossier {marque}/{audit}.
 */
export async function deleteAudit(db: Db, brandId: string, auditId: string): Promise<{ ok: true; warning?: string } | { ok: false; error: string }> {
  const fail = { ok: false as const, error: "L'audit n'a pas pu être supprimé. Réessayez." };
  try {
    const { data, error } = await db.from("audits").delete().eq("id", auditId).eq("brand_profile_id", brandId).select("id");
    if (error || !Array.isArray(data) || data.length !== 1) return fail;
    const dir = `${brandId}/${auditId}`;
    const listed = await db.storage.from("audits").list(dir);
    if (listed.error) return { ok: true, warning: "L'audit est supprimé, mais ses fichiers n'ont pas pu être retirés." };
    const paths = ((listed.data ?? []) as { name: string }[]).map((f) => `${dir}/${f.name}`);
    if (paths.length) {
      const removed = await db.storage.from("audits").remove(paths);
      if (removed.error) return { ok: true, warning: "L'audit est supprimé, mais ses fichiers n'ont pas pu être retirés." };
    }
    return { ok: true };
  } catch {
    return fail;
  }
}

/** Après suppression : la liste sans l'audit ; si c'était l'audit affiché, on affiche le plus récent restant. */
export function afterDelete<T extends Row>(audits: T[], current: T | null, id: string): { audits: T[]; current: T | null } {
  const rest = audits.filter((a) => a.id !== id);
  if (!current) return { audits: rest, current: null };
  return { audits: rest, current: current.id === id ? rest[0] ?? null : current };
}
