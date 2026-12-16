/** Repères concrets d'un critère de la grille d'audit : ce que valent 0, 3 et 5. */
export default function AuditScale({ scale }: { scale: { 0: string; 3: string; 5: string } }) {
  return (
    <span className="mt-1.5 grid gap-0.5 text-[13px] text-ink-secondary">
      {([0, 3, 5] as const).map((n) => (
        <span key={n}><b className="font-semibold text-ink">{n}</b> : {scale[n]}</span>
      ))}
    </span>
  );
}
