"use client";
import { Users } from "lucide-react";
import EditableText from "../EditableText";

export type Segment = { name: string; description: string; need: string; barriers?: string; channels?: string; language?: string; best_time?: string };

const DETAILS = [["barriers", "Freins"], ["channels", "Où le toucher"], ["language", "Langue et registre"], ["best_time", "Meilleur moment"]] as const;

// Pleine largeur comme les autres cadres de « Ma marque » ; les cibles se rangent côte à côte.
export default function TargetsCard({ segments, onChange }: { segments: Segment[]; onChange: (next: Segment[]) => void }) {
  return (
    <article id="cibles" className="card-flat scroll-mt-6 lg:col-span-2">
      <div className="flex items-center gap-3"><span aria-hidden className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-accent"><Users size={19} strokeWidth={1.8} /></span><h2 className="section-title">Cibles prioritaires</h2></div>
      <div className="mt-3 grid items-start gap-4 md:grid-cols-2 lg:grid-cols-3">
        {segments.map((s, i) => {
          const upd = (k: keyof Segment) => (v: string) => onChange(segments.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
          return (
            <div key={i} className="min-w-0 break-words rounded-xl bg-canvas p-3">
              <EditableText label={`Nom du segment ${i + 1}`} className="font-semibold" value={s.name} onSave={upd("name")} />
              <EditableText multiline label={`Description du segment ${i + 1}`} className="text-[15px]" value={s.description} onSave={upd("description")} />
              <EditableText multiline label={`Besoin du segment ${i + 1}`} className="text-[15px] text-ink-secondary" value={s.need} onSave={upd("need")} />
              {DETAILS.some(([k]) => s[k]) && (
                <dl className="mt-1 space-y-1 border-t hairline pt-2 text-[14px]">
                  {DETAILS.map(([k, label]) => (
                    <div key={k}><dt className="caption font-semibold uppercase tracking-[0.08em]">{label}</dt><dd><EditableText multiline label={`${label} du segment ${i + 1}`} className="text-[14px]" value={s[k] ?? ""} onSave={upd(k)} /></dd></div>
                  ))}
                </dl>
              )}
            </div>
          );
        })}
      </div>
    </article>
  );
}
