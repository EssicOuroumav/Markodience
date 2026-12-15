import { createHash, randomBytes } from "node:crypto";

/** Licences Agence : le titulaire compte pour une licence, chaque membre pour une autre. */
export function seatsUsage(seats: number, members: number) {
  const total = Math.max(1, Math.floor(seats));
  const used = Math.min(total, 1 + Math.max(0, members));
  return { total, used, full: used >= total, label: `${total} licence${total > 1 ? "s" : ""} : ${used} utilisée${used > 1 ? "s" : ""}` };
}

/** Lien d'invitation : jeton aléatoire de 256 bits ; seule son empreinte SHA-256 est gardée en base. */
export const hashInviteToken = (token: string) => createHash("sha256").update(token, "utf8").digest("hex");
export function newInviteToken() {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: hashInviteToken(token) };
}

const MESSAGES: [string, string][] = [
  ["LICENCES_PLEINES", "Toutes vos licences sont utilisées"],
  ["INVITATION_INVALIDE", "Invitation invalide ou expirée"],
  ["AGENCE_REQUISE", "Les invitations sont réservées au titulaire d'un abonnement Agence"],
  ["DEJA_MEMBRE", "Vous faites déjà partie d'une équipe"],
  ["DEJA_TITULAIRE", "Vous avez déjà votre propre équipe : retirez vos membres avant de rejoindre une autre équipe"],
  ["CONNEXION_REQUISE", "Connexion requise"],
];
export function inviteErrorMessage(dbMessage: string | null | undefined): string {
  return MESSAGES.find(([code]) => (dbMessage ?? "").includes(code))?.[1] ?? "Une erreur est survenue. Réessayez.";
}

/** Format d'un jeton d'invitation dans l'adresse (tout autre texte est refusé sans rien ouvrir). */
export const isInviteToken = (t: string | null | undefined) => /^[A-Za-z0-9_-]{20,100}$/.test(t ?? "");

/**
 * Ce que montrent Mon compte et Mon palier. Un membre d'équipe ne voit ni l'achat, ni l'abonnement,
 * ni la suppression du compte (il quitte d'abord l'équipe), ni les invitations.
 */
export function accountView({ owner, team, plan, subPlan }: { owner: boolean; team: unknown; plan: string; subPlan?: string | null }) {
  const member = Boolean(team);
  // Le propriétaire voit tout en Agence, mais n'invite que s'il s'est attribué un vrai abonnement Agence (la base l'exige).
  const agence = owner ? subPlan === "agence" : plan === "agence";
  return {
    canDelete: !owner && !member,
    canLeave: member,
    showTeamPanel: agence && !member,
    showPricing: !member,
    showSubscription: !member,
  };
}

/** Note du propriétaire sans abonnement Agence enregistré : comment obtenir le panneau Équipe. */
export function ownerTeamNote({ owner, team, subPlan }: { owner: boolean; team: unknown; subPlan?: string | null }): string | null {
  if (!owner || team || subPlan === "agence") return null;
  return "Pour inviter des personnes, attribuez-vous le palier Agence dans Administration > Utilisateurs (2 licences ou plus) : le panneau Équipe apparaîtra ici.";
}
