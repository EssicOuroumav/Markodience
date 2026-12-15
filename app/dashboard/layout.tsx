import Image from "next/image";
import Link from "next/link";
import ProgressRefresher from "@/components/ProgressRefresher";
import BrandSwitcher from "@/components/BrandSwitcher";
import Sidebar from "@/components/Sidebar";
import SubscriptionBanner from "@/components/SubscriptionBanner";
import { showRenewalBanner } from "@/lib/subscription";
import UpgradeToast from "@/components/UpgradeToast";
import { AiAvailabilityProvider } from "@/components/AiAvailability";
import { aiAvailable } from "@/lib/ai/available";
import { getDashboardContext } from "@/lib/brand";
import { PLANS, canCreateProfile } from "@/lib/plans";
import { getBrandProgress } from "@/lib/progress";
import { brandTheme } from "@/lib/theme";

export const metadata = { title: "Mon espace", robots: { index: false, follow: false } };

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { profiles, active, plan, owner, user, periodEnd, team, lastPlan, seats } = await getDashboardContext();
  const progress = await getBrandProgress();
  const canAdd = !team && (owner || canCreateProfile(plan, profiles.length));
  return (
    <div className="studio relative min-h-screen bg-canvas" style={brandTheme(active.primary_color) as React.CSSProperties}>
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[420px] bg-[radial-gradient(60%_100%_at_70%_0%,rgb(var(--rgb-accent)/0.08),transparent)]" />
      <header className="sticky top-0 z-40 flex h-14 items-center justify-between gap-3 border-b border-[var(--color-border-soft)] bg-white/90 px-4 backdrop-blur md:hidden">
        <Link href="/dashboard" className="flex items-center gap-2"><Image src="/logo-mark.png" alt="" width={26} height={26} /><span className="text-[16px] font-semibold tracking-heading">Markodience</span></Link>
        <BrandSwitcher profiles={profiles} activeId={active.id} canCreate={canAdd} />
      </header>
      <div>
        <Sidebar plan={plan} owner={owner} email={user.email ?? ""} brand={active} progress={{ percent: progress.percent, done: progress.done }} brandCount={profiles.length} brandMax={owner ? null : PLANS[plan].maxProfiles}
          switcher={<BrandSwitcher profiles={profiles} activeId={active.id} canCreate={canAdd} variant="sidebar" />} />
        <main className="px-4 pb-20 pt-6 md:ml-[256px] md:px-8 md:pt-8">
          {showRenewalBanner({ team }) && <SubscriptionBanner plan={plan} periodEnd={periodEnd} owner={owner} lastPlan={lastPlan} seats={seats} />}
          <UpgradeToast />
          <ProgressRefresher />
          <AiAvailabilityProvider available={aiAvailable()}>{children}</AiAvailabilityProvider>
        </main>
      </div>
    </div>
  );
}
