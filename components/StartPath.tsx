import Link from "next/link";
import { ArrowRight, Check, Lock } from "lucide-react";
import type { startPath } from "@/lib/startPath";

/** Bloc « Par où commencer » de l'accueil : les étapes dans l'ordre, un seul bouton vers la suivante. */
export default function StartPath({ path }: { path: ReturnType<typeof startPath> }) {
  const { steps, next, complete, blocked } = path;
  const list = (
    <ol className="mt-4 grid gap-2">
      {steps.map((s) => {
        const current = next?.n === s.n;
        return (
          <li key={s.n} className={`flex flex-wrap items-center gap-3 rounded-2xl px-3 py-2.5 ${current ? "bg-accent-soft ring-1 ring-accent/30" : ""}`}>
            <span aria-hidden className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[14px] font-semibold ${s.done ? "bg-success text-white" : current ? "bg-accent text-white" : "bg-black/[0.06] text-ink-secondary"}`}>
              {s.done ? <Check size={15} strokeWidth={3} /> : s.n}
            </span>
            <div className="min-w-0 flex-1">
              <Link href={s.href} className={`text-[15px] font-semibold hover:underline ${s.locked ? "text-ink-secondary" : ""}`}>{s.title}</Link>
              <p className="text-[13px] text-ink-secondary">{s.why}</p>
            </div>
            {current ? (
              <span className="flex items-center gap-2">
                <span className="rounded-pill bg-white px-2.5 py-0.5 text-[12px] font-semibold text-ink-secondary">À faire</span>
                <Link href={s.href} className="btn-primary !py-2">Commencer ici <ArrowRight size={16} /></Link>
              </span>
            ) : s.locked ? (
              <span className="flex items-center gap-1 rounded-pill bg-black/[0.05] px-2.5 py-0.5 text-[12px] font-medium text-ink-secondary"><Lock size={11} />Réservé aux paliers payants</span>
            ) : (
              <span className={`rounded-pill px-2.5 py-0.5 text-[12px] font-semibold ${s.done ? "bg-success/15 text-success" : "bg-black/[0.05] text-ink-secondary"}`}>{s.done ? "Fait" : "À faire"}</span>
            )}
          </li>
        );
      })}
    </ol>
  );

  if (complete) {
    return (
      <details className="card-flat">
        <summary className="flex cursor-pointer list-none items-center gap-2 text-[15px] font-semibold"><Check size={17} className="text-success" />Parcours terminé : toutes les étapes sont faites. <span className="caption font-normal">Revoir les étapes</span></summary>
        {list}
      </details>
    );
  }
  return (
    <section className="card-flat">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="section-title">Par où commencer</h2>
        {next && <p className="caption font-semibold">Étape {next.n} sur {steps.length}</p>}
      </div>
      <p className="mt-1 text-[14px] text-ink-secondary">{blocked ? "Les étapes disponibles sont faites. Les étapes restantes sont réservées aux paliers payants." : "Suivez les étapes dans l’ordre : chacune s’appuie sur la précédente."}</p>
      {list}
    </section>
  );
}
