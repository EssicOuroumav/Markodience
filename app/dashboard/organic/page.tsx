import OrganicTab from "@/components/OrganicTab";
import { getDashboardContext } from "@/lib/brand";
import { lockedView } from "@/lib/gate";
import { organicRead } from "@/lib/plan/schemas";
import { normalizeLever } from "@/lib/organicLever";

export default async function OrganicPage() {
  const { supabase, active, plan } = await getDashboardContext();
  const locked = lockedView(plan, "editorial", "organic");
  if (locked) return locked;
  const [{ data }, { data: kpis }] = await Promise.all([
    supabase.from("brand_strategy").select("organic, organic_done").eq("brand_profile_id", active.id).maybeSingle(),
    supabase.from("kpi_definitions").select("name").eq("brand_profile_id", active.id).order("position"),
  ]);
  const parsed = organicRead.safeParse(data?.organic);
  const levers = parsed.success ? parsed.data.levers.map(normalizeLever) : [];
  const done = Array.isArray(data?.organic_done) ? (data?.organic_done as number[]).filter((n) => Number.isInteger(n)) : [];
  return <OrganicTab key={active.id} brandId={active.id} levers={levers} initialDone={done} kpiNames={(kpis ?? []).map((k) => k.name)} />;
}
