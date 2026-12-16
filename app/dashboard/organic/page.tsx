import OrganicTab from "@/components/OrganicTab";
import { getDashboardContext } from "@/lib/brand";
import { lockedView } from "@/lib/gate";
import { organicRead } from "@/lib/plan/schemas";
import { loadKpiNames, normalizeLever } from "@/lib/organicLever";

export default async function OrganicPage() {
  const { supabase, active, plan } = await getDashboardContext();
  const locked = lockedView(plan, "editorial", "organic");
  if (locked) return locked;
  const [{ data }, kpiNames] = await Promise.all([
    supabase.from("brand_strategy").select("organic, organic_done").eq("brand_profile_id", active.id).maybeSingle(),
    loadKpiNames(supabase, active.id),
  ]);
  const parsed = organicRead.safeParse(data?.organic);
  const done = Array.isArray(data?.organic_done) ? (data?.organic_done as number[]).filter((n) => Number.isInteger(n)) : [];
  // Un levier déjà coché garde sa forme ponctuelle : sa coche n'est pas perdue.
  const levers = parsed.success ? parsed.data.levers.map((l, i) => normalizeLever(l, done.includes(i))) : [];
  return <OrganicTab key={active.id} brandId={active.id} levers={levers} initialDone={done} kpiNames={kpiNames} />;
}
