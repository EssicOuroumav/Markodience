/** Actions sur un audit enregistré : suppression (ligne et fichiers envoyés). */
type Db = { from(table: string): any; storage: { from(bucket: string): any } }; // eslint-disable-line @typescript-eslint/no-explicit-any
type Row = { id: string; created_at: string; report_data: unknown };

/** Supprime les fichiers du dossier {marque}/{audit}, puis la ligne. Les fichiers ne servent plus après l'analyse. */
export async function deleteAudit(db: Db, brandId: string, auditId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const fail = { ok: false as const, error: "L'audit n'a pas pu être supprimé. Réessayez." };
  try {
    const dir = `${brandId}/${auditId}`;
    const { data: files } = await db.storage.from("audits").list(dir);
    const paths = ((files ?? []) as { name: string }[]).map((f) => `${dir}/${f.name}`);
    if (paths.length) await db.storage.from("audits").remove(paths);
    const { error } = await db.from("audits").delete().eq("id", auditId).eq("brand_profile_id", brandId);
    return error ? fail : { ok: true };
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
