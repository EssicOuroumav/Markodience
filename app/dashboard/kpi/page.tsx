import Link from "next/link";
import PerformanceTab, { type KpiAction, type KpiDefinition, type KpiValue } from "@/components/PerformanceTab";
import KpiTab, { type KpiReport } from "@/components/KpiTab";
import { getDashboardContext } from "@/lib/brand";
import { lockedView } from "@/lib/gate";
import { footerBrand } from "@/lib/whiteLabel";
import PageHeader from "@/components/PageHeader";
import { auditScoreParts, auditSeries } from "@/lib/auditTrend";
import { kpiRead } from "@/lib/plan/schemas";
import { PLANS } from "@/lib/plans";
import { customIndicators, normalizeObjectives } from "@/lib/objectives";
import { syncIndicators } from "@/lib/kpiUnify";

export default async function KpiPage() {
  const { supabase, user, active, plan } = await getDashboardContext();
  const locked = lockedView(plan, "kpi");
  if (locked) return locked;
  // Indicateurs de base et reprise des anciens rapports (sans effet si la migration n'est pas encore appliquée).
  const { data: oldReports } = await supabase.from("kpi_reports").select("month, data").eq("brand_profile_id", active.id);
  const { data: ident } = await supabase.from("brand_identity").select("marketing_objectives").eq("brand_profile_id", active.id).maybeSingle();
  await syncIndicators(supabase, active.id, oldReports ?? [], customIndicators(normalizeObjectives(ident?.marketing_objectives)));
  const DEF_SELECT = "id, name, unit, direction, baseline, target, period, source, frequency, alert_threshold, owner, corrective_action";
  const loadDefs = async () => {
    const withMetric = await supabase.from("kpi_definitions").select(`${DEF_SELECT}, metric`).eq("brand_profile_id", active.id).order("position");
    return withMetric.error ? supabase.from("kpi_definitions").select(DEF_SELECT).eq("brand_profile_id", active.id).order("position") : withMetric;
  };
  const [{ data: reports }, { data: brand }, { data: identity }, { data: strategy }, { data: defs }, { data: vals }, { data: acts }, { data: audits }] = await Promise.all([
    supabase.from("kpi_reports").select("id, month, data, submitted_at, deadline").eq("brand_profile_id", active.id).order("month", { ascending: false }),
    supabase.from("brand_profiles").select("kpi_deadline_day").eq("id", active.id).single(),
    supabase.from("brand_identity").select("marketing_objectives").eq("brand_profile_id", active.id).maybeSingle(),
    supabase.from("brand_strategy").select("kpi_plan").eq("brand_profile_id", active.id).maybeSingle(),
    loadDefs(),
    supabase.from("kpi_values").select("id, definition_id, month, value").eq("brand_profile_id", active.id).order("month", { ascending: false }).limit(1500),
    supabase.from("kpi_actions").select("id, definition_id, title, owner, due_date, status, created_at").eq("brand_profile_id", active.id).order("created_at", { ascending: false }).limit(150),
    supabase.from("audits").select("id, created_at, report_data").eq("brand_profile_id", active.id).order("created_at", { ascending: false }).limit(200),
  ]);
  const planned = kpiRead.safeParse(strategy?.kpi_plan);
  const auditBy = auditSeries((audits ?? []) as { id: string; created_at: string; report_data: unknown }[]);
  return (
    <section className="rise">
      <PageHeader tab="kpi" />
      <p className="mb-6 text-[15px] text-ink-secondary">
        <span className="font-semibold text-ink">Dernier score d&apos;audit : </span>
        {auditBy.length === 0 ? <Link href="/dashboard/audit" className="text-accent underline">aucun audit, faites le premier</Link> : auditScoreParts(auditBy).map((a, i) => (
          <span key={a.network} className={a.tone === "down" ? "text-danger" : a.tone === "up" ? "text-success" : ""}>{i > 0 && " · "}{a.text}</span>
        ))}
      </p>
      <PerformanceTab key={`perf-${active.id}`} brandId={active.id} initialDefs={(defs as KpiDefinition[]) ?? []} initialValues={((vals ?? []) as KpiValue[]).map((v) => ({ ...v, value: Number(v.value) }))} initialActions={(acts as KpiAction[]) ?? []} planIndicators={planned.success ? planned.data.rows.map((r) => r.indicator) : []} reports={(reports as KpiReport[]) ?? []} deadlineDay={brand?.kpi_deadline_day ?? 5} />
      <details open className="mt-8">
        <summary className="cursor-pointer text-[16px] font-semibold">Rapports envoyés (export PDF)</summary>
        <div className="mt-4">
          <KpiTab
            embedded
            historyOnly
            key={active.id}
            brandId={active.id}
            brandName={active.name}
            brandColor={active.primary_color}
            logoUrl={active.logo_url}
            deadlineDay={brand?.kpi_deadline_day ?? 5}
            initial={(reports as KpiReport[]) ?? []}
            watermark={PLANS[plan].exportWatermark}
            footer={footerBrand(plan, user.user_metadata)}
            customIndicators={customIndicators(normalizeObjectives(identity?.marketing_objectives))}
          />
        </div>
      </details>
    </section>
  );
}
