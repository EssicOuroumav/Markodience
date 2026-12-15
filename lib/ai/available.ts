/** La génération par l'IA est-elle configurée sur ce serveur ? Renvoie un booléen, jamais la valeur de la clé. */
export function aiAvailable(env: Record<string, string | undefined> = process.env): boolean {
  return env.AI_MOCK === "1" || (env.ANTHROPIC_API_KEY ?? "").trim() !== "";
}
