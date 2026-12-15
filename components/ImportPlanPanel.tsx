"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { MAX_BYTES, type ImportError, type ImportRows } from "@/lib/planImport";
import { applyImport, previewImport, type ImportSummary } from "@/lib/planImportApply";
import { buildImportPrompt } from "@/lib/planPrompt";

/**
 * « Importer un plan » : on dépose un fichier ou on colle son contenu, on voit l'aperçu, puis on confirme.
 * Aucun appel à l'IA : le contrôle et l'écriture se font dans le navigateur, avec les droits de l'utilisateur.
 */
export default function ImportPlanPanel({ brandId, existing, brand, onClose }: { brandId: string; existing: { pillars: number; channels: string[] }; brand: { name: string; sector?: string | null; about?: string | null; pillars: string[] }; onClose: () => void }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [errors, setErrors] = useState<ImportError[]>([]);
  const [preview, setPreview] = useState<{ rows: ImportRows; summary: ImportSummary } | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [copied, setCopied] = useState<"ok" | "error" | null>(null);

  async function copyPrompt() {
    try {
      await navigator.clipboard.writeText(buildImportPrompt({ ...brand, channels: existing.channels }));
      setCopied("ok");
    } catch {
      setCopied("error");
    }
  }

  function check(value: string) {
    setMessage(null);
    const r = previewImport(value, existing);
    if (r.ok) {
      setErrors([]);
      setPreview({ rows: r.rows, summary: r.summary });
    } else {
      setPreview(null);
      setErrors(r.errors);
    }
  }

  async function onFile(file: File | undefined) {
    if (!file) return;
    if (file.size > MAX_BYTES) {
      setPreview(null);
      setErrors([{ path: "fichier", message: "Le fichier dépasse 2 Mo : il est refusé." }]);
      return;
    }
    const content = await file.text();
    setText(content);
    check(content);
  }

  async function run() {
    if (!preview) return;
    setBusy(true);
    setMessage(null);
    const r = await applyImport(createClient(), brandId, preview.rows);
    setBusy(false);
    if (!r.ok) return setMessage(r.error);
    setPreview(null);
    setText("");
    setMessage(`Plan importé : ${r.counts.pillars} piliers, ${r.counts.networks} réseaux, ${r.counts.weeks} semaines, ${r.counts.posts} publications.`);
    router.refresh();
  }

  const s = preview?.summary;
  return (
    <section className="card mt-6 space-y-4" aria-label="Importer un plan">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-[20px]">Importer un plan</h2>
          <p className="caption mt-1">Déposez un fichier .json ou collez son contenu. Rien n&apos;est écrit avant votre confirmation, et aucune génération par l&apos;IA n&apos;est utilisée.</p>
        </div>
        <button type="button" className="btn-ghost" onClick={onClose}>Fermer</button>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <label className="btn-secondary cursor-pointer">
          Choisir un fichier
          <input type="file" accept="application/json,.json" className="sr-only" onChange={(e) => void onFile(e.target.files?.[0])} />
        </label>
        <button type="button" className="btn-secondary" onClick={copyPrompt}>Copier la consigne pour mon IA</button>
        <span className="caption">ou collez le contenu ci-dessous</span>
      </div>
      {copied === "ok" && <p role="status" className="caption">Consigne copiée. Collez-la dans votre IA, puis collez sa réponse ci-dessous.</p>}
      {copied === "error" && <p role="alert" className="text-[14px] text-danger">La copie a échoué : autorisez le presse-papiers dans votre navigateur et réessayez.</p>}
      <textarea aria-label="Contenu du plan" className="input min-h-[140px] font-mono text-[13px]" value={text} onChange={(e) => { setText(e.target.value); setPreview(null); setErrors([]); }} placeholder='{ "version": 1, "piliers": [ … ] }' />
      <button type="button" className="btn-secondary" disabled={!text.trim() || busy} onClick={() => check(text)}>Contrôler le fichier</button>

      {errors.length > 0 && (
        <div role="alert" className="rounded-2xl border border-danger/30 bg-danger/5 p-4">
          <p className="text-[15px] font-semibold">Le fichier n&apos;est pas accepté ({errors.length} {errors.length > 1 ? "erreurs" : "erreur"}). Rien n&apos;a été écrit.</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-[14px]">
            {errors.slice(0, 20).map((e, i) => (
              <li key={i}><span className="font-mono text-[13px]">{e.path}</span> : {e.message}</li>
            ))}
          </ul>
          {errors.length > 20 && <p className="caption mt-2">… et {errors.length - 20} autres.</p>}
        </div>
      )}

      {s && (
        <div className="rounded-2xl border border-accent/20 bg-accent-soft/40 p-4">
          <p className="text-[15px] font-semibold">Aperçu : le fichier est valide</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-[14px]">
            <li>{s.pillars} piliers, {s.networks} réseaux, {s.weeks} semaines, {s.posts} publications</li>
            <li>{s.organic} leviers organiques, {s.kpis} indicateurs</li>
            {s.replacesPillars > 0 && <li>Remplacera vos {s.replacesPillars} piliers actuels</li>}
            {s.replacesChannels.length > 0 && <li>Remplacera la ligne éditoriale de : {s.replacesChannels.join(", ")}</li>}
            <li>Conservera les publications déjà rédigées, à valider, programmées ou publiées</li>
            <li>Complétera les fiches réseau existantes sans effacer leurs textes</li>
          </ul>
          <button type="button" className="btn-primary mt-3" disabled={busy} onClick={run}>{busy ? "Import en cours…" : "Importer maintenant"}</button>
        </div>
      )}

      {message && <p role="status" className="text-[15px] font-medium">{message}</p>}
    </section>
  );
}
