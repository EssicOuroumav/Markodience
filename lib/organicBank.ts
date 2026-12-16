import type { FullLever, Lever } from "./organicLever";
import { MAX_LEVERS } from "./strategyEdit";

/** Leviers organiques classiques, à choisir sans IA. Le réseau est laissé à « Tous les réseaux » : à préciser selon la marque. */
export const LEVER_BANK: FullLever[] = [
  { title: "Répondre à chaque commentaire", why: "Un commentaire qui reçoit une réponse fait revenir la personne et montre que la marque écoute.", action: "Répondre à tous les commentaires et messages de la veille, avant midi.", network: "", frequency: "daily", due: "", kpi: "Engagement" },
  { title: "Stories du quotidien", why: "Les stories gardent la marque dans l'esprit des abonnés entre deux publications.", action: "Publier au moins trois stories : coulisses, sondage ou question.", network: "", frequency: "weekly", due: "", kpi: "Engagement" },
  { title: "Publication commune avec un partenaire", why: "Le public du partenaire découvre la marque sans budget publicitaire.", action: "Choisir un partenaire proche, préparer une publication commune et la publier sur les deux comptes.", network: "", frequency: "monthly", due: "", kpi: "Portée" },
  { title: "Live questions-réponses", why: "Le direct crée un rendez-vous et beaucoup d'échanges en peu de temps.", action: "Annoncer un live trois jours avant, puis le tenir 20 minutes en répondant aux questions.", network: "", frequency: "monthly", due: "", kpi: "Engagement" },
  { title: "Concours simple", why: "Un concours bien réglé attire de nouveaux abonnés qui correspondent à la cible.", action: "Lancer un concours (s'abonner, commenter, identifier deux amis) avec un lot lié à la marque et une date de tirage.", network: "", frequency: "once", due: "", kpi: "Nouveaux abonnés" },
  { title: "Partage dans les groupes locaux", why: "Les groupes de quartier ou de métier touchent des personnes qui ne suivent pas encore la marque.", action: "Partager la meilleure publication de la semaine dans deux groupes pertinents, en respectant leurs règles.", network: "Facebook", frequency: "weekly", due: "", kpi: "Portée" },
  { title: "Témoignage client ou bénéficiaire", why: "La parole d'un client rassure davantage que la parole de la marque.", action: "Recueillir un témoignage (texte, photo ou courte vidéo) et le publier avec l'accord de la personne.", network: "", frequency: "monthly", due: "", kpi: "Engagement" },
  { title: "Lien de contact dans chaque publication", why: "Un moyen de contact visible transforme l'intérêt en demande.", action: "Ajouter le lien WhatsApp ou le site dans la légende de chaque publication de la semaine.", network: "", frequency: "weekly", due: "", kpi: "Contacts WhatsApp" },
  { title: "Collaboration avec un créateur local", why: "Un créateur apprécié de la cible prête sa confiance à la marque.", action: "Proposer à un créateur local une vidéo ou un échange de visibilité, avec un message clair à transmettre.", network: "", frequency: "once", due: "", kpi: "Nouveaux abonnés" },
  { title: "Republier les contenus des abonnés", why: "Les abonnés qui voient leur contenu partagé parlent davantage de la marque.", action: "Repérer les mentions de la marque et en republier au moins une, en remerciant la personne.", network: "Instagram", frequency: "weekly", due: "", kpi: "Engagement" },
  { title: "Profil et bio à jour", why: "Un profil complet convertit les visiteurs en abonnés.", action: "Vérifier photo, bio, horaires, lien et coordonnées sur chaque réseau, et corriger ce qui est faux.", network: "", frequency: "monthly", due: "", kpi: "Nouveaux abonnés" },
  { title: "Publier aux heures où la cible est en ligne", why: "Une publication vue dès sa sortie est davantage montrée par le réseau.", action: "Relever dans les statistiques les deux meilleurs créneaux et y programmer les publications du mois.", network: "", frequency: "monthly", due: "", kpi: "Portée" },
];

/** Ajoute les leviers choisis à la fin, sans doublon de titre, dans la limite de 40. */
export function addFromBank(levers: Lever[], done: number[], titles: string[]): { levers: Lever[]; done: number[]; added: number; refused?: string } {
  const have = new Set(levers.map((l) => l.title.trim().toLowerCase()));
  const picks = LEVER_BANK.filter((l) => titles.includes(l.title) && !have.has(l.title.toLowerCase()));
  const room = Math.max(0, MAX_LEVERS - levers.length);
  const kept = picks.slice(0, room).map((l) => ({ ...l }));
  const refused = picks.length > room ? `Vous avez atteint ${MAX_LEVERS} leviers : ${picks.length - room} levier(s) non ajouté(s).` : undefined;
  return { levers: [...levers, ...kept], done, added: kept.length, ...(refused ? { refused } : {}) };
}
