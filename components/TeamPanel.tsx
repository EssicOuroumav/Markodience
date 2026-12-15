"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Copy, UserPlus, Users } from "lucide-react";

type Member = { member_id: string; email: string; covered: boolean };

/** Licences Agence : compteur, lien d'invitation à copier, membres et retrait. */
export default function TeamPanel({ label, full, members }: { label: string; full: boolean; members: Member[] }) {
  const router = useRouter();
  const [link, setLink] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function post(url: string, body?: unknown) {
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body ?? {}) });
    return (await res.json().catch(() => ({ ok: false, error: "Une erreur est survenue. Réessayez." }))) as { ok: boolean; error?: string; link?: string };
  }
  async function invite() {
    setBusy(true); setMsg(null);
    try {
      const r = await post("/api/team/invite");
      if (!r.ok || !r.link) return setMsg(r.error ?? "Une erreur est survenue. Réessayez.");
      setLink(r.link);
    } finally { setBusy(false); }
  }
  async function copy() {
    if (!link) return;
    try { await navigator.clipboard.writeText(link); setMsg("Lien copié. Envoyez-le par WhatsApp ou par e-mail."); }
    catch { setMsg("Copie impossible : sélectionnez le lien et copiez-le à la main."); }
  }
  async function remove(m: Member) {
    if (!window.confirm(`Retirer ${m.email} de l'équipe ? Cette personne ne verra plus vos marques.`)) return;
    setBusy(true); setMsg(null);
    try {
      const r = await post("/api/team/remove", { member_id: m.member_id });
      if (!r.ok) return setMsg(r.error ?? "Le retrait a échoué. Réessayez.");
      router.refresh();
    } finally { setBusy(false); }
  }

  return (
    <section className="card-flat !p-6" aria-labelledby="equipe">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="equipe" className="flex items-center gap-2 text-[20px]"><Users size={18} />Équipe</h2>
          <p className="caption mt-1">{label}. Vous comptez pour une licence ; chaque personne invitée pour une autre.</p>
        </div>
        <button type="button" className="btn-primary" onClick={invite} disabled={busy || full} title={full ? "Toutes vos licences sont utilisées" : undefined}>
          <UserPlus size={16} />Inviter
        </button>
      </div>
      {full && <p className="caption mt-3">Toutes vos licences sont utilisées. Ajoutez une licence depuis « Mon palier » pour inviter quelqu&apos;un d&apos;autre.</p>}
      {link && (
        <div className="mt-4 rounded-2xl bg-canvas p-4">
          <p className="text-[14px]">Lien à usage unique, valable 7 jours. Tout lien créé avant celui-ci est annulé.</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <input readOnly className="input min-w-0 flex-1 text-[13px]" value={link} onFocus={(e) => e.currentTarget.select()} aria-label="Lien d'invitation" />
            <button type="button" className="btn-secondary" onClick={copy}><Copy size={15} />Copier</button>
          </div>
        </div>
      )}
      {msg && <p role="status" className="mt-3 text-[14px]">{msg}</p>}
      <ul className="mt-4 divide-y divide-black/5">
        {members.length === 0 && <li className="py-2 text-[14px] text-ink-secondary">Aucun membre pour l&apos;instant.</li>}
        {members.map((m) => (
          <li key={m.member_id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span className="text-[15px]">{m.email}{!m.covered && <span className="caption ml-2 text-danger">sans licence : accès suspendu</span>}</span>
            <button type="button" className="btn-ghost !py-1 text-[14px] hover:text-danger" onClick={() => remove(m)} disabled={busy}>Retirer</button>
          </li>
        ))}
      </ul>
    </section>
  );
}
