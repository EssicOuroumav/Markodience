"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function LeaveTeamButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function leave() {
    if (!window.confirm("Quitter l'équipe ? Vous ne verrez plus les marques de la personne qui vous a invité.")) return;
    setBusy(true); setError(null);
    try {
      const res = await fetch("/api/team/leave", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      const r = (await res.json().catch(() => ({ ok: false }))) as { ok: boolean; error?: string };
      if (!r.ok) return setError(r.error ?? "Impossible de quitter l'équipe. Réessayez.");
      router.push("/dashboard");
      router.refresh();
    } finally { setBusy(false); }
  }
  return (
    <>
      <p className="text-[15px] text-ink-secondary">Vous faites partie d&apos;une équipe : quittez-la d&apos;abord. Vous pourrez ensuite supprimer votre compte et vos propres données.</p>
      <button type="button" className="btn-secondary mt-4" onClick={leave} disabled={busy}>Quitter l&apos;équipe</button>
      {error && <p role="alert" className="mt-3 text-[15px] text-danger">{error}</p>}
    </>
  );
}
