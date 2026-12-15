"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function AcceptInvite({ token }: { token: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function accept() {
    setBusy(true); setError(null);
    try {
      const res = await fetch("/api/team/accept", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }) });
      const r = (await res.json().catch(() => ({ ok: false }))) as { ok: boolean; error?: string };
      if (!r.ok) return setError(r.error ?? "Invitation invalide ou expirée");
      router.push("/dashboard");
      router.refresh();
    } finally { setBusy(false); }
  }
  return (
    <div className="mt-6">
      <button type="button" className="btn-primary" onClick={accept} disabled={busy}>Rejoindre l&apos;équipe</button>
      {error && <p role="alert" className="mt-3 text-[15px] text-danger">{error}</p>}
    </div>
  );
}
