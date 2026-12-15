import { ROLES } from "./plan/schemas";

/** Consigne à coller dans une IA de conversation : fiche de la marque + format d'import exact + exemple court. Aucun envoi automatique. */

export const EXAMPLE_START = "=== DEBUT DE L'EXEMPLE ===";
export const EXAMPLE_END = "=== FIN DE L'EXEMPLE ===";

export type PromptBrand = { name: string; sector?: string | null; about?: string | null; channels: string[]; pillars: string[] };

const EXAMPLE = {
  version: 1,
  marque: { nom: "Atelier Exemple", secteur: "Artisanat", mission: "Montrer le travail d'un atelier de quartier.", slogan: "Fait main, bien montré.", ton: { faire: ["Parler simplement"], eviter: ["Le jargon"] } },
  piliers: [
    { nom: "Coulisses", part: 60, role: "transparence", description: "Le travail en train de se faire.", exemples: ["Story", "Reel"] },
    { nom: "Conseils", part: 40, role: "pedagogie", description: "Un conseil utile par publication.", exemples: ["Carrousel"] },
  ],
  reseaux: [
    {
      nom: "Instagram",
      frequence: "2 publications par semaine",
      format_prioritaire: "Reel",
      heures: "18h30",
      regles: [{ titre: "Légende", texte: "Trois lignes au maximum, puis un appel clair." }],
      semaine_type: [{ jour: "Lundi", pilier: "Conseils", format: "Carrousel", idee: "Un conseil de la semaine", accroche: "Le conseil à retenir" }],
      series: [{ nom: "Le jeudi des coulisses", jours: ["Jeudi"], description: "Chaque jeudi, une coulisse." }],
      semaines: [
        {
          debut: "2027-03-01",
          theme: "Lancement",
          publications: [
            { date: "2027-03-01", pilier: "Conseils", format: "Carrousel", idee: "Trois erreurs à éviter", accroche: "Vous faites cette erreur ?", legende: "Trois erreurs courantes et comment les corriger." },
            { date: "2027-03-04", pilier: "Coulisses", format: "Reel", idee: "Une journée à l'atelier", accroche: "Dans les coulisses" },
          ],
        },
      ],
    },
  ],
  leviers_organiques: [{ nom: "Répondre aux commentaires", action: "Répondre à chaque commentaire sous 24 h.", frequence: "Chaque jour" }],
  indicateurs: [{ nom: "Abonnés Instagram", unite: "abonnés", objectif: 500 }],
};

// Retire adresses électroniques, clés et identifiants longs que la fiche pourrait contenir.
const clean = (s: string, max: number) =>
  s
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "[adresse retirée]")
    .replace(/\b(sk|pk|rk|key|token)[-_][A-Za-z0-9_-]{8,}/gi, "[clé retirée]")
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, "[identifiant retiré]")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);

export function buildImportPrompt(b: PromptBrand): string {
  const list = (xs: string[]) => { const k = xs.map((x) => clean(x, 60)).filter(Boolean); return k.length ? k.join(", ") : "aucun pour l'instant"; };
  return `Tu es mon assistant en stratégie de contenu pour les réseaux sociaux. Écris en français, avec vouvoiement, sans emojis.

MA MARQUE
- Nom : ${clean(b.name, 120)}
- Secteur : ${clean(b.sector ?? "", 120) || "non précisé"}
- Présentation : ${clean(b.about ?? "", 600) || "non précisée"}
- Réseaux actuels : ${list(b.channels)}
- Piliers de contenu actuels : ${list(b.pillars)}

CE QUE JE TE DEMANDE
Propose-moi un plan de contenu complet pour cette marque. Réponds UNIQUEMENT avec un fichier JSON valide (aucun texte avant ou après, pas de bloc de code), que je collerai dans l'écran « Importer un plan » de mon application.

FORMAT EXACT
{
  "version": 1,                         // toujours 1
  "marque": { "nom", "secteur", "mission", "slogan", "ton": { "faire": [textes], "eviter": [textes] } },
  "piliers": [ { "nom", "part" (nombre entier en %), "role", "description", "exemples": [textes] } ],
  "reseaux": [ {
      "nom", "frequence", "format_prioritaire", "heures",
      "regles": [ { "titre", "texte" } ],
      "semaine_type": [ { "jour", "pilier", "format", "idee", "accroche" } ],
      "series": [ { "nom", "jours": [textes], "description" } ],
      "semaines": [ { "debut" (lundi, AAAA-MM-JJ), "theme", "publications": [ { "date" (AAAA-MM-JJ), "pilier", "format", "idee", "accroche", "legende" (facultatif) } ] } ]
  } ],
  "leviers_organiques": [ { "nom", "action", "frequence" (facultatif) } ],
  "indicateurs": [ { "nom", "unite" (20 signes au plus, facultatif), "objectif" (nombre, facultatif) } ]
}

RÈGLES
- Les parts ("part") des piliers sont des pourcentages dont le total fait exactement 100.
- Chaque "pilier" d'une publication doit être le nom exact d'un pilier de la liste "piliers".
- Les dates sont réelles, au format AAAA-MM-JJ ; la date d'une publication est comprise dans sa semaine (du "debut" au 6e jour suivant).
- Les semaines d'un même réseau se suivent de 7 jours en 7 jours à partir de la première, sans doublon.
- Un nom de réseau, de pilier ou de semaine n'apparaît qu'une fois.
- "role" d'un pilier (facultatif) : l'une de ces valeurs exactes : ${ROLES.join(", ")}.
- Limites : 12 piliers au plus, 10 réseaux au plus, 12 règles par réseau, 21 jours dans la semaine type, 12 séries par réseau, 40 leviers organiques, 40 indicateurs.
- Le fichier fait moins de 2 Mo et compte au plus 2000 publications.

EXEMPLE COURT (à adapter à ma marque, ne le recopie pas tel quel)
${EXAMPLE_START}
${JSON.stringify(EXAMPLE, null, 2)}
${EXAMPLE_END}
`;
}
