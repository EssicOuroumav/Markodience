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

/** Titre de l'action créée depuis un point d'amélioration : le réseau devant, pour s'y retrouver dans Performance. */
export const actionTitle = (network: string | null | undefined, title: string) => (network ? `${network} : ${title}` : title).slice(0, 200);

type ActionDb = { from(table: string): any }; // eslint-disable-line @typescript-eslint/no-explicit-any

/** Crée l'action corrective (à faire) dans Performance, sauf si une action de même titre existe déjà. */
export async function addImprovementAction(db: ActionDb, brandId: string, network: string | null | undefined, title: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const t = actionTitle(network, title);
  try {
    const { data: existing, error: readErr } = await db.from("kpi_actions").select("title").eq("brand_profile_id", brandId).eq("title", t);
    if (readErr) return { ok: false, error: "L'action n'a pas pu être ajoutée. Réessayez." };
    if ((existing ?? []).length) return { ok: true };
    const { data, error } = await db.from("kpi_actions").insert({ brand_profile_id: brandId, definition_id: null, title: t, owner: "", status: "a_faire" }).select("id").single();
    if (error || !data) return { ok: false, error: error?.code === "42501" ? "Action refusée : il faut un palier payant, et 150 actions au plus par marque." : "L'action n'a pas pu être ajoutée. Réessayez." };
    return { ok: true };
  } catch {
    return { ok: false, error: "L'action n'a pas pu être ajoutée. Réessayez." };
  }
}
