import { aiAvailable } from "@/lib/ai/available";
import Link from "next/link";
import { Pencil, Sparkles } from "lucide-react";
import BrandLogo from "@/components/BrandLogo";
import ScoreRing from "@/components/ScoreRing";
import StartPath from "@/components/StartPath";
import { getDashboardContext } from "@/lib/brand";
import { hasBrandInfo } from "@/lib/brandInfo";
import { dateLabel, monthLabel } from "@/lib/kpi";
import { getOverview } from "@/lib/overview";
import { getBrandProgress } from "@/lib/progress";
import { POST_STATUS_LABEL, type PostStatus } from "@/lib/posts";
import { hasFeature } from "@/lib/plans";
import { startPath } from "@/lib/startPath";
import { TABS } from "@/lib/tabs";

export default async function DashboardHome() {
  const { active, user, owner, plan } = await getDashboardContext();
  const [pr, ov] = await Promise.all([getBrandProgress(), getOverview()]);
  const { auditScore, kpiState, kpiDeadline, month } = pr;
  const firstName = ((user.user_metadata?.full_name as string | undefined) ?? "").split(" ")[0];
  const info = ov.info;
  const intro = info.about || ov.mission;
  const path = startPath({
    brandId: active.id,
    presented: !!intro || hasBrandInfo(info),
    done: pr.done,
    locked: (slug) => { const t = TABS.find((x) => x.slug === slug); return !!t && !hasFeature(plan, t.feature); },
  });


  return (
    <div className="rise space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Vue d’ensemble</p>
          <h1 className="mt-1 text-[32px] leading-tight tracking-[-0.03em]">{firstName ? `Bonjour ${firstName},` : "Bonjour,"} <span className="text-ink-secondary">voici {active.name}.</span></h1>
        </div>
      </header>

      <section className="card-flat relative overflow-hidden">
        <span aria-hidden className="absolute inset-x-0 top-0 h-1.5" style={{ background: `linear-gradient(90deg, ${active.primary_color ?? "var(--color-accent)"}, transparent)` }} />
        <div className="flex flex-wrap items-center gap-4">
          <BrandLogo src={active.logo_url} name={active.name} color={active.primary_color} size="md" />
          <div className="min-w-0 flex-1">
            <p className="text-[18px] font-semibold leading-tight">{active.name} <span className="caption font-normal">· {active.sector ?? "Secteur non renseigné"}</span></p>
            {intro ? <p className="mt-1 line-clamp-2 max-w-3xl text-[15px] text-ink-secondary">{intro}</p> : <Link href={`/dashboard/brands/${active.id}`} className="mt-1 inline-block text-[14px] text-accent">Présentez la marque en deux phrases →</Link>}
            {hasBrandInfo(info) && (
              <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[13px]">
                {info.website && <a href={info.website} target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">Site web</a>}
                {Object.entries(info.socials).map(([n, url]) => <a key={n} href={url} target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">{n}</a>)}
                {info.links.map((l) => <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">{l.label}</a>)}
              </p>
            )}
          </div>
          <div className="flex flex-col items-center gap-1">
            <ScoreRing value={path.percent} size={64} stroke={7} label={`Avancement : ${path.doneCount} étapes faites sur ${path.steps.length}`} />
            <span className="caption font-medium">Avancement</span>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href={aiAvailable() ? "/dashboard/plan" : "/dashboard/editorial"} className="btn-secondary !py-2"><Sparkles size={15} />{!aiAvailable() ? "Importer un plan" : ov.planBuilt ? "Mettre à jour le plan" : "Construire le plan avec l'IA"}</Link>
            <Link href={`/dashboard/brands/${active.id}`} className="btn-ghost !py-2"><Pencil size={15} />Fiche</Link>
          </div>
        </div>
      </section>

      <StartPath path={path} />

      <section className="card-flat">
        <h2 className="section-title">Cette semaine</h2>
        <dl className="mt-3 grid gap-3 sm:grid-cols-3">
          <div><dt className="caption">Publications à venir</dt><dd className="num text-[22px] font-semibold">{ov.upcoming.length}</dd></div>
          <div>
            <dt className="caption">Indicateurs du mois</dt>
            <dd className={`text-[16px] font-semibold ${kpiState === "late" ? "text-danger" : ""}`}>
              <Link href="/dashboard/kpi" className="hover:underline">{kpiState === "submitted" ? "Rapport envoyé" : kpiState === "late" ? "En retard" : "À saisir"}</Link>
              <span className="caption block font-normal">{monthLabel(month)} · échéance {dateLabel(kpiDeadline)}</span>
            </dd>
          </div>
          <div><dt className="caption">Dernier score d&apos;audit</dt><dd className="text-[16px] font-semibold"><Link href="/dashboard/audit" className="hover:underline">{typeof auditScore === "number" ? `${Math.round(auditScore)} / 100` : "Aucun audit"}</Link></dd></div>
        </dl>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t hairline pt-3">
          <h3 className="text-[15px] font-semibold">Prochaines publications</h3>
          <Link href="/dashboard/posts" className="text-[14px] font-medium text-accent">Voir le calendrier →</Link>
        </div>
        {ov.upcoming.length === 0 ? (
          <p className="mt-2 text-[15px] text-ink-secondary">Aucune publication à venir. Ajoutez-en depuis le Calendrier, ou importez un plan.</p>
        ) : (
          <ul className="mt-2 divide-y hairline">
            {ov.upcoming.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-3 py-2.5 text-[15px]">
                <span className="num w-[92px] shrink-0 font-semibold">{p.scheduled_date ? dateLabel(p.scheduled_date) : "—"}</span>
                {p.channel && <span className="rounded-pill bg-accent-soft px-2.5 py-0.5 text-[12px] font-medium text-accent">{p.channel}</span>}
                <span className="min-w-0 flex-1 truncate text-ink-secondary">{p.text || "Sans texte"}</span>
                <span className="rounded-pill bg-black/[0.06] px-2.5 py-0.5 text-[12px] font-medium">{POST_STATUS_LABEL[p.status as PostStatus] ?? p.status}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
      {owner && <p className="caption">Mode propriétaire : aucun quota, tous les onglets ouverts.</p>}
    </div>
  );
}
