/** Destinations autorisées après le retour d'un lien de messagerie (liste blanche : jamais d'URL venant de l'extérieur). */
const ALLOWED = ["/dashboard", "/reset-password"] as const;

export function safeNext(next: string | null | undefined): (typeof ALLOWED)[number] {
  return (ALLOWED as readonly string[]).includes(next ?? "") ? (next as (typeof ALLOWED)[number]) : "/dashboard";
}

/** Retour après connexion : seulement une page d'invitation d'équipe de ce site, sinon le tableau de bord. */
export function safeLoginNext(next: string | null | undefined): string {
  return /^\/invitation\/[A-Za-z0-9_-]{20,100}$/.test(next ?? "") ? (next as string) : "/dashboard";
}
