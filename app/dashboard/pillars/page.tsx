import { PLANS } from "@/lib/plans";
import { footerBrand } from "@/lib/whiteLabel";
import PillarsTab, { type Pillar } from "@/components/PillarsTab";
import { getDashboardContext } from "@/lib/brand";
import { normalizeObjectives } from "@/lib/objectives";
import type { Diagnostic } from "@/lib/strategy/schemas";

const COLUMNS = "id, name, description, examples, pct, role, objective, persona_ids, subthemes, cta, kpi, rationale, status";

export default async function PillarsPage() {
  const { supabase, user, active, plan } = await getDashboardContext();
  const [{ data: pillars }, { data: identity }, { data: personas }, { data: ideas }] = await Promise.all([
    supabase.from("content_pillars").select(COLUMNS).eq("brand_profile_id", active.id).order("pct", { ascending: false, nullsFirst: false }),
    supabase.from("brand_identity").select("positioning, marketing_objectives, diagnostic").eq("brand_profile_id", active.id).maybeSingle(),
    supabase.from("personas").select("id, name").eq("brand_profile_id", active.id).order("position"),
    supabase.from("content_ideas").select("pillar_id, status").eq("brand_profile_id", active.id),
  ]);
  const list = (pillars ?? []) as Pillar[];
  const objectives = normalizeObjectives(identity?.marketing_objectives).map((o) => o.text);
  const diagnostic = (identity?.diagnostic as Diagnostic | null) ?? null;
  const ideaCounts = Object.fromEntries(list.map((p) => [p.id, { total: (ideas ?? []).filter((i) => i.pillar_id === p.id).length, kept: (ideas ?? []).filter((i) => i.pillar_id === p.id && (i.status === "retenue" || i.status === "produite")).length }]));
  return <PillarsTab key={active.id} brandId={active.id} initial={list} objectives={objectives} personas={personas ?? []} diagnostic={diagnostic} ideaCounts={ideaCounts}
    brandName={active.name} exportOpts={{ color: active.primary_color, logo: active.logo_url, watermark: PLANS[plan].exportWatermark, footer: footerBrand(plan, user.user_metadata) }} />;
}
