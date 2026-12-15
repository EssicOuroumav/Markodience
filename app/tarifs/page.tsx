import type { Metadata } from "next";
import Link from "next/link";
import { Check } from "lucide-react";
import { PLANS } from "@/lib/plans";
import PlanEmblem from "@/components/PlanEmblem";
import { BRAND_LINE, DISCOUNT_LINE, PLAN_BULLETS, planButtonClass, planCardClass, priceLine } from "@/lib/offer";

export const metadata: Metadata = {
  title: "Tarifs",
  description: "Markodience en francs CFA : Gratuit, Pro 12 000 XOF par mois, Agence 18 000 XOF par licence et par mois. Paiement par mobile money ou carte.",
};

export default function TarifsPage() {
  return (
    <main className="min-h-screen bg-canvas px-5 py-12 md:py-20">
      <div className="mx-auto max-w-5xl">
        <Link href="/" className="text-[15px] font-semibold text-accent">Markodience</Link>
        <h1 className="mt-6 text-[clamp(30px,4vw,44px)] leading-tight tracking-[-0.03em]">Tarifs en francs CFA</h1>
        <p className="mt-3 max-w-2xl text-[17px] text-ink-secondary">Commencez gratuitement. Payez par mobile money ou par carte, au mois, sans engagement : chaque mois payé s&apos;ajoute à la date de fin.</p>
        <p className="mt-2 max-w-2xl text-[15px] text-ink-secondary">{BRAND_LINE}</p>
        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {(["gratuit", "pro", "agence"] as const).map((id) => (
            <article key={id} className={`${planCardClass(id)} p-7`}>
              <PlanEmblem id={id} />
              <h2 className="text-[22px]">{PLANS[id].label}</h2>
              <p className="mt-3 text-[20px] font-semibold">{priceLine(id)}</p>
              <ul className="mt-6 flex-1 space-y-2.5">
                {PLAN_BULLETS[id].map((b) => (
                  <li key={b} className="flex items-start gap-2 text-[15px]"><Check size={17} className={`mt-0.5 shrink-0 ${id === "pro" ? "text-white/85" : "text-accent"}`} />{b}</li>
                ))}
              </ul>
              <Link href="/signup" className={`mt-7 ${planButtonClass(id)}`}>{id === "gratuit" ? "Créer mon espace gratuit" : `Commencer, puis choisir ${PLANS[id].label}`}</Link>
            </article>
          ))}
        </div>
        <p className="mt-8 text-[14px] text-ink-secondary">{DISCOUNT_LINE}</p>
      </div>
    </main>
  );
}
