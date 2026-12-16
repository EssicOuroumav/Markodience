import { weeksForMonths } from "@/lib/lineExtend";

type Props = {
  channel: string; networks: number; hasWeeks: boolean; busy: boolean;
  months: number; scope: "one" | "all";
  onMonths: (m: number) => void; onScope: (s: "one" | "all") => void; onExtend: () => void;
};

/** Formulaire « Prolonger la ligne » : durée, réseau affiché ou tous, bouton désactivé tant que la ligne n'a pas de semaine. */
export default function ExtendLineForm({ channel, networks, hasWeeks, busy, months, scope, onMonths, onScope, onExtend }: Props) {
  return (
    <div className="card-flat mt-3 flex flex-wrap items-end gap-3">
      <div>
        <label className="label" htmlFor="extend-months">Prolonger la ligne de</label>
        <select id="extend-months" className="input" value={months} onChange={(e) => onMonths(Number(e.target.value))}>
          {[1, 2, 3, 4, 5, 6].map((m) => (<option key={m} value={m}>{m} mois ({weeksForMonths(m)} semaines)</option>))}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="extend-scope">Pour</label>
        <select id="extend-scope" className="input" value={scope} onChange={(e) => onScope(e.target.value as "one" | "all")}>
          <option value="one">{channel}</option>
          {networks > 1 && <option value="all">Tous les réseaux</option>}
        </select>
      </div>
      <button type="button" className="btn-secondary" onClick={onExtend} disabled={busy || !hasWeeks}>
        {busy ? "Prolongation…" : "Prolonger"}
      </button>
      <p className="caption basis-full">
        {hasWeeks
          ? "Ajoute des semaines vides à la suite de la dernière, avec leurs dates, en gardant le format, la fréquence et l’horaire. Rien n’est effacé."
          : "Ajoutez d’abord une semaine : la prolongation part de la dernière."}
      </p>
    </div>
  );
}
