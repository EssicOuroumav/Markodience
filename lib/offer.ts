import { PLANS, formatXof, type PlanId } from "./plans";

/** Offre publique, partagée par l'accueil, la page /tarifs et les cartes de prix du tableau de bord. */

/** Les six outils du menu, tels qu'annoncés au public (chaque slug est un écran réel). */
export const FEATURES = [
  { slug: "pillars", art: "pillars", title: "Piliers de contenu", text: "Les grands thèmes qui donnent de la cohérence à chacune de vos publications, avec la part de chacun." },
  { slug: "editorial", art: "calendar", title: "Ligne éditoriale", text: "Une trame hebdomadaire par réseau, que vous écrivez à la main ou que vous importez depuis un fichier." },
  { slug: "posts", art: "calendar", title: "Calendrier", text: "Vos publications semaine par semaine, avec légende et statut, exportables vers un tableur ou votre agenda." },
  { slug: "organic", art: "identity", title: "Stratégie organique", text: "Des actions sans budget publicitaire, à ajouter, ordonner et cocher une fois faites." },
  { slug: "kpi", art: "chart", title: "Performance", text: "Vos indicateurs saisis chaque mois, leur évolution et un rapport PDF prêt à envoyer." },
  { slug: "audit", art: "audit", title: "Audit", text: "Une note sur 100 pour votre présence en ligne, à la main avec une grille de 8 critères ou avec l'IA." },
] as const;

/** « Ma marque » : la fiche de chaque marque, socle des six outils. */
export const BRAND_LINE = "Ma marque réunit l'identité, la charte et la tonalité de chaque marque : elle nourrit les six outils.";
export const DISCOUNT_LINE = "Tarif réduit pour les associations et ONG sur justificatif. Facturation annuelle sur devis pour les structures publiques.";

export const PLAN_BULLETS: Record<PlanId, string[]> = {
  gratuit: ["1 marque", "Identité, piliers, tonalité", "Exports avec filigrane"],
  pro: ["Jusqu'à 3 marques", "Ligne éditoriale, calendrier, stratégie organique, performance, audit", "Import de plan, export du calendrier (tableur, agenda)", "Exports sans filigrane"],
  agence: ["Jusqu'à 10 marques", "Tout le palier Pro", "Une personne invitée par licence (vous comptez pour une)", "Marque blanche et export multi-clients"],
};

/** Prix affiché, toujours lu dans lib/plans (les montants payés sont recalculés par le serveur). */
export function priceLine(id: PlanId): string {
  const p = PLANS[id];
  if (p.pricePerSeat) return `${formatXof(p.pricePerSeat)} / licence / mois (${p.minSeats ?? 2} licences minimum)`;
  return p.price ? `${formatXof(p.price)} / mois` : formatXof(0);
}

/** Carte de prix : Pro en dégradé de la couleur de la marque active (Markodience hors tableau de bord), les autres claires avec un liseré. */
export function planCardClass(id: PlanId): string {
  if (id === "pro") return "plan-card plan-card-featured";
  return id === "agence" ? "plan-card plan-card-tier plan-card-agence" : "plan-card plan-card-tier";
}

/** Emblème de chaque palier (nom de l'icône) : la pousse, l'étincelle, l'équipe. */
export const PLAN_EMBLEM = { gratuit: "Sprout", pro: "Sparkles", agence: "Users" } as const;

const BTN = "inline-flex w-full items-center justify-center rounded-pill px-5 py-3 text-[16px] font-semibold transition disabled:opacity-60";
/** Bouton de la carte Gratuit : contour de la couleur de la marque. */
export const PLAN_BUTTON_OUTLINE = `${BTN} border-2 border-accent bg-transparent text-accent hover:bg-accent-soft`;
/** Bouton de la carte Agence : plein, couleur de la marque, sans dégradé. */
export const PLAN_BUTTON_SOLID = `${BTN} bg-accent text-white hover:bg-accent-strong`;

/** Bouton posé sur la carte Pro : blanc, texte de la couleur de la marque. */
export const PLAN_BUTTON_ON_FEATURED = "inline-flex w-full items-center justify-center rounded-pill bg-white px-5 py-3 text-[16px] font-semibold text-accent shadow-sm transition hover:bg-white/90 disabled:opacity-60";

/** Bouton d'une carte de prix selon le palier. */
export function planButtonClass(id: PlanId): string {
  if (id === "pro") return PLAN_BUTTON_ON_FEATURED;
  return id === "agence" ? PLAN_BUTTON_SOLID : PLAN_BUTTON_OUTLINE;
}
