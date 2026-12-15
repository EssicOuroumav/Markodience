"use client";

import { useState } from "react";

/** Relance le paiement du même palier (et des mêmes licences) ; le montant est recalculé par le serveur. */
export default function RenewButton({ plan, seats }: { plan: "pro" | "agence"; seats: number }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function renew() {
    setBusy(true); setError(null);
    try {
      const res = await fetch("/api/checkout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ plan, seats }) });
      const json = (await res.json().catch(() => null)) as { url?: string; error?: string } | null;
      if (res.ok && json?.url) { window.location.assign(json.url); return; }
      setError(json?.error ?? "Le paiement n'a pas pu démarrer. Réessayez.");
    } catch {
      setError("Connexion impossible. Vérifiez votre réseau et réessayez.");
    }
    setBusy(false);
  }
  return (
    <span className="flex flex-col items-end gap-1">
      <button type="button" className="btn-primary !px-5 !py-2 !text-[15px]" onClick={renew} disabled={busy}>{busy ? "Redirection…" : "Renouveler"}</button>
      {error && <span role="alert" className="text-[13px] text-danger">{error}</span>}
    </span>
  );
}
