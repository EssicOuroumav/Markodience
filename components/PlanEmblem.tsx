import { Sparkles, Sprout, Users, type LucideIcon } from "lucide-react";
import { PLAN_EMBLEM } from "@/lib/offer";
import type { PlanId } from "@/lib/plans";

const ICONS: Record<(typeof PLAN_EMBLEM)[PlanId], LucideIcon> = { Sprout, Sparkles, Users };

/** Emblème rond du palier, dans la couleur de la marque active (blanc sur la carte Pro). */
export default function PlanEmblem({ id }: { id: PlanId }) {
  const Icon = ICONS[PLAN_EMBLEM[id]];
  return (
    <span className="plan-emblem" aria-hidden="true">
      <Icon size={22} strokeWidth={2.2} />
    </span>
  );
}
