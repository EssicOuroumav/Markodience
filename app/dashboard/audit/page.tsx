import { PLANS } from "@/lib/plans";
import { footerBrand } from "@/lib/whiteLabel";
import AuditTab, { type AuditRow } from "@/components/AuditTab";
import { getDashboardContext } from "@/lib/brand";
import { lockedView } from "@/lib/gate";

export default async function AuditPage() {
  const { supabase, user, active, plan } = await getDashboardContext();
  const locked = lockedView(plan, "audit");
  if (locked) return locked;
  const [{ data }, { data: acts }] = await Promise.all([
    supabase.from("audits").select("id, created_at, report_data").eq("brand_profile_id", active.id).order("created_at", { ascending: false }),
    supabase.from("kpi_actions").select("title").eq("brand_profile_id", active.id).limit(150),
  ]);
  return <AuditTab key={active.id} brandId={active.id} initial={(data as AuditRow[]) ?? []} actionTitles={(acts ?? []).map((a) => a.title)}
    brandName={active.name} brandColor={active.primary_color} logoUrl={active.logo_url} watermark={PLANS[plan].exportWatermark} footer={footerBrand(plan, user.user_metadata)} />;
}
