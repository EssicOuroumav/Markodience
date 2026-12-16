import { Check } from "lucide-react";
import { doneLabel, type Frequency } from "@/lib/organicLever";

/** Case « faite » d'un levier (libellé selon la fréquence) et pastille « En retard ». */
export default function LeverStatus({ ok, late, frequency, onToggle }: { ok: boolean; late: boolean; frequency: Frequency; onToggle?: () => void }) {
  return (
    <>
      <button type="button" aria-pressed={ok} onClick={onToggle} className={`flex items-center gap-2 rounded-xl border px-3 py-1.5 text-[14px] font-medium transition ${ok ? "border-success/40 bg-success/10" : "border-black/15 bg-white hover:border-accent/40"}`}>
        <span className={`flex h-4 w-4 items-center justify-center rounded border ${ok ? "border-success bg-success text-white" : "border-black/25 bg-white"}`}>{ok && <Check size={11} strokeWidth={3.5} />}</span>
        {doneLabel(frequency)}
      </button>
      {late && <span className="rounded-pill bg-danger/10 px-2.5 py-1 text-[13px] font-semibold text-danger">En retard</span>}
    </>
  );
}
