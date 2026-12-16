import { FileDown } from "lucide-react";

/** Bouton « Exporter en PDF » : désactivé, avec la raison, quand il n'y a rien à exporter. */
export default function PdfExportButton({ busy, onExport, emptyReason }: { busy: boolean; onExport: () => void; emptyReason: string | null }) {
  return (
    <span className="inline-flex flex-col items-end">
      <button type="button" className="btn-secondary gap-2" onClick={onExport} disabled={busy || !!emptyReason} title={emptyReason ?? undefined}>
        <FileDown size={16} aria-hidden />{busy ? "Export…" : "Exporter en PDF"}
      </button>
      {emptyReason && <span className="caption mt-1">{emptyReason}</span>}
    </span>
  );
}
