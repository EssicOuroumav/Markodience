"use client";

import Link from "next/link";
import { createContext, useContext } from "react";

const Ctx = createContext(true);

/** Dit aux écrans si la génération par l'IA est disponible (lu côté serveur, sans aucun secret). */
export function AiAvailabilityProvider({ available, children }: { available: boolean; children: React.ReactNode }) {
  return <Ctx.Provider value={available}>{children}</Ctx.Provider>;
}

export function useAiAvailable(): boolean {
  return useContext(Ctx);
}

/** Texte au survol d'un bouton grisé faute d'IA. */
export const AI_OFF_TITLE = "Indisponible : la génération par l'IA n'est pas configurée sur ce serveur. Saisissez à la main ou importez un plan.";

/** Explique, sous un bouton grisé, de génération quand l'IA n'est pas disponible : saisie à la main ou import, jamais une impasse. */
export function NoAiNotice({ what, manual }: { what: string; manual?: string }) {
  return (
    <p role="note" className="rounded-2xl border border-black/10 bg-white px-4 py-3 text-[14px] text-ink-secondary">
      {what} {manual ? `${manual} ` : "Saisir à la main reste possible. "}
      <Link href="/dashboard/editorial" className="font-semibold text-accent underline">Importer un plan</Link> (depuis la Ligne éditoriale) remplit piliers, semaines, publications et indicateurs d&apos;un coup.
    </p>
  );
}
