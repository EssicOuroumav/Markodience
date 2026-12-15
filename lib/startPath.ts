import type { TabSlug } from "./tabs";

/** Parcours « Par où commencer » de l'accueil : les 8 étapes du métier, dans l'ordre. */
export type StartStep = { n: number; slug: TabSlug | "fiche"; title: string; why: string; href: string; done: boolean; locked: boolean };

const STEPS: { slug: TabSlug | "fiche"; title: string; why: string }[] = [
  { slug: "fiche", title: "Présenter la marque", why: "Secteur, présentation en deux phrases, site et réseaux." },
  { slug: "identity", title: "Ma marque", why: "Mission, valeurs, positionnement et objectifs de la communication." },
  { slug: "personas", title: "Cibles", why: "À qui la marque parle : besoins, freins, ce qui les fait agir (dans Ma marque)." },
  { slug: "audit", title: "Audit de l'existant", why: "Où en sont vos réseaux aujourd'hui : un score et des priorités." },
  { slug: "pillars", title: "Piliers de contenu", why: "Les grands thèmes dont la marque parle, reliés aux objectifs." },
  { slug: "editorial", title: "Ligne éditoriale", why: "Quoi publier, sur quel réseau et quel jour de la semaine." },
  { slug: "posts", title: "Calendrier", why: "Les publications rédigées, validées et planifiées." },
  { slug: "kpi", title: "Performance", why: "Les résultats du mois, à saisir chaque mois pour ajuster." },
];

export function startPath(a: { brandId: string; presented: boolean; done: Partial<Record<string, boolean>>; locked: (slug: TabSlug) => boolean }) {
  const steps: StartStep[] = STEPS.map((s, i) => {
    const locked = s.slug !== "fiche" && a.locked(s.slug);
    return {
      ...s,
      n: i + 1,
      href: s.slug === "fiche" ? `/dashboard/brands/${a.brandId}` : s.slug === "personas" ? "/dashboard/brand#cibles" : `/dashboard/${s.slug}`,
      done: !locked && (s.slug === "fiche" ? a.presented : !!a.done[s.slug]),
      locked,
    };
  });
  const doneCount = steps.filter((s) => s.done).length;
  const open = steps.filter((s) => !s.locked);
  const next = open.find((s) => !s.done) ?? null;
  return { steps, next, doneCount, percent: Math.round((doneCount / steps.length) * 100), complete: doneCount === steps.length, blocked: next === null && doneCount < steps.length };
}
