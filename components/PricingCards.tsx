"use client";

import { useState } from "react";
import { PLANS, MAX_SEATS, formatXof, priceFor, type PlanId } from "@/lib/plans";
import { PLAN_BULLETS as BULLETS, PLAN_BUTTON_ON_FEATURED, planButtonClass, planCardClass } from "@/lib/offer";
import PlanEmblem from "@/components/PlanEmblem";


export default function PricingCards({ currentPlan }: { currentPlan: PlanId }) {
  const [seats, setSeats] = useState(PLANS.agence.minSeats ?? 2);
  const [busy, setBusy] = useState<PlanId | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function choose(plan: "pro" | "agence") {
    setError(null);
    setBusy(plan);
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan, seats: plan === "agence" ? seats : 1 }),
      });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.url) {
        window.location.assign(json.url);
        return;
      }
      setError(json?.error ?? "Le paiement n'a pas pu démarrer. Réessayez.");
    } catch {
      setError("Connexion impossible. Vérifiez votre réseau et réessayez.");
    }
    setBusy(null);
  }

  const minSeats = PLANS.agence.minSeats ?? 2;
  return (
    <div>
      <div className="grid items-stretch gap-6 xl:grid-cols-3">
        {(["gratuit", "pro", "agence"] as const).map((id) => {
          const p = PLANS[id];
          const current = id === currentPlan;
          return (
            <article key={id} className={`${planCardClass(id)} p-7 ${current ? "ring-2 ring-accent ring-offset-2" : ""}`}>
              {current && <span className={`absolute -top-3 right-6 rounded-pill px-3 py-1 text-[12px] font-semibold shadow-sm ${id === "pro" ? "bg-white text-accent ring-2 ring-accent" : "bg-accent text-white"}`}>Palier actuel</span>}
              <PlanEmblem id={id} />
              <h2 className={`text-[22px]${id === "pro" ? " text-white" : ""}`}>{p.label}</h2>
              <p className="mt-2 text-[28px] font-semibold tracking-heading">
                {id === "gratuit" && "0 XOF"}
                {id === "pro" && formatXof(priceFor("pro"))}
                {id === "agence" && formatXof(priceFor("agence", seats))}
                {id !== "gratuit" && <span className={`text-[15px] font-normal ${id === "pro" ? "text-white/60" : "text-ink-secondary"}`}> / mois</span>}
              </p>
              {id === "agence" && (
                <div className="mt-2 flex items-center gap-2">
                  <label htmlFor="seats" className="caption">Licences</label>
                  <button type="button" className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-accent/40 bg-white text-[16px] font-semibold text-accent transition hover:bg-accent-soft" aria-label="Moins de licences" onClick={() => setSeats((s) => Math.max(minSeats, s - 1))}>−</button>
                  <input id="seats" type="number" min={minSeats} max={MAX_SEATS} className="input !w-20 !py-1.5 text-center" value={seats}
                    onChange={(e) => setSeats(Math.min(MAX_SEATS, Math.max(minSeats, Math.floor(Number(e.target.value)) || minSeats)))} />
                  <button type="button" className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-accent/40 bg-white text-[16px] font-semibold text-accent transition hover:bg-accent-soft" aria-label="Plus de licences" onClick={() => setSeats((s) => Math.min(MAX_SEATS, s + 1))}>+</button>
                </div>
              )}
              {id === "agence" && <p className="caption mt-1">{seats} × {formatXof(PLANS.agence.pricePerSeat ?? 0)}</p>}
              <ul className="mt-4 flex-1 list-disc space-y-1 pl-5 text-[15px]">
                {BULLETS[id].map((b) => (<li key={b}>{b}</li>))}
              </ul>
              {current ? (
                <p className={`mt-6 text-center text-[15px] font-medium ${id === "pro" ? "text-white" : "text-accent"}`}>Votre palier actuel</p>
              ) : id === "gratuit" ? null : (
                <button type="button" className={`mt-6 ${id === "pro" ? PLAN_BUTTON_ON_FEATURED : planButtonClass(id)}`} disabled={busy !== null} onClick={() => choose(id)}>
                  {busy === id ? "Redirection…" : "Choisir ce palier"}
                </button>
              )}
            </article>
          );
        })}
      </div>
      {error && <p role="alert" className="mt-4 text-[15px] text-danger">{error}</p>}
      <p className="caption mt-6">Paiement sécurisé par mobile money ou carte via PayDunya. Abonnement d&apos;un mois, sans renouvellement automatique.</p>
    </div>
  );
}
