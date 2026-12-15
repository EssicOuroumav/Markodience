import { dateLabel } from "./kpi";

/** Jours restants avant une date d'échéance (YYYY-MM-DD), calculés en UTC. Négatif si la date est passée. */
export function daysUntil(dateIso: string, now: Date = new Date()): number {
  const target = Date.parse(`${dateIso.slice(0, 10)}T00:00:00Z`);
  const today = Date.parse(`${now.toISOString().slice(0, 10)}T00:00:00Z`);
  return Math.round((target - today) / 86_400_000);
}

export type SubscriptionNotice =
  | { kind: "expiring"; days: number }
  | { kind: "expired"; daysAgo: number }
  | null;

/**
 * Avertissement à afficher selon l'état de l'abonnement :
 * palier payant qui expire dans 7 jours ou moins, ou abonnement échu (retour au palier gratuit).
 * Le propriétaire et les comptes gratuits sans historique n'ont jamais d'avertissement.
 */
export function subscriptionNotice(activePlan: string, periodEnd: string | null, owner: boolean, now: Date = new Date()): SubscriptionNotice {
  if (owner || !periodEnd) return null;
  const days = daysUntil(periodEnd, now);
  if (activePlan !== "gratuit") return days >= 0 && days <= 7 ? { kind: "expiring", days } : null;
  return days < 0 ? { kind: "expired", daysAgo: -days } : null;
}

/** Renouveler : même palier payant et même nombre de licences que le dernier abonnement (rien pour un compte jamais payant). */
export function renewalRequest(lastPlan: string | null | undefined, seats: number): { plan: "pro" | "agence"; seats: number } | null {
  if (lastPlan !== "pro" && lastPlan !== "agence") return null;
  return { plan: lastPlan, seats: lastPlan === "agence" ? Math.max(2, Math.floor(seats)) : 1 };
}

/** Texte du bandeau, avec la date en clair. */
export function renewalText(notice: Exclude<SubscriptionNotice, null>, periodEnd: string, planLabel: string): string {
  if (notice.kind === "expired") return `Votre abonnement a pris fin le ${dateLabel(periodEnd)}. Vos données sont conservées, mais les outils payants sont en lecture seule jusqu'au renouvellement.`;
  const when = notice.days === 0 ? "aujourd'hui" : notice.days === 1 ? "demain" : `dans ${notice.days} jours`;
  return `Votre palier ${planLabel} prend fin ${when}, le ${dateLabel(periodEnd)}. Renouvelez-le pour garder l'accès : le nouveau mois s'ajoute à cette date.`;
}

/** Un membre d'équipe n'a pas de bandeau : son accès vient du titulaire, et Renouveler lui ferait payer un abonnement inutile. */
export const showRenewalBanner = ({ team }: { team: unknown }) => !team;
