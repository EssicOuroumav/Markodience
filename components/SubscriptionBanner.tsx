import Link from "next/link";
import { AlertCircle, Clock } from "lucide-react";
import { PLANS, isPlanId } from "@/lib/plans";
import { renewalRequest, renewalText, subscriptionNotice } from "@/lib/subscription";
import RenewButton from "./RenewButton";

/** Bandeau d'avertissement : abonnement bientôt échu ou déjà échu. */
export default function SubscriptionBanner({ plan, periodEnd, owner, lastPlan = null, seats = 1 }: { plan: string; periodEnd: string | null; owner: boolean; lastPlan?: string | null; seats?: number }) {
  const notice = subscriptionNotice(plan, periodEnd, owner);
  if (!notice || !periodEnd) return null;
  const label = isPlanId(plan) ? PLANS[plan].label : "";
  const renewal = renewalRequest(lastPlan ?? plan, seats);
  const expiring = notice.kind === "expiring";
  return (
    <div role="status" className={`mb-6 flex flex-wrap items-center gap-3 rounded-2xl border px-5 py-4 ${expiring ? "border-warning/40 bg-warning/12" : "border-black/10 bg-white"} shadow-card`}>
      <span aria-hidden className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${expiring ? "bg-warning/30" : "bg-canvas"}`}>{expiring ? <Clock size={18} /> : <AlertCircle size={18} />}</span>
      <p className="min-w-0 flex-1 text-[15px]">{renewalText(notice, periodEnd, label)}</p>
      {renewal ? <RenewButton plan={renewal.plan} seats={renewal.seats} /> : <Link href="/dashboard/upgrade" className="btn-primary !px-5 !py-2 !text-[15px]">Renouveler</Link>}
    </div>
  );
}
