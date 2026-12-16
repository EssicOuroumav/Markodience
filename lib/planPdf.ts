import autoTable from "jspdf-autotable";
import { jsPDF } from "jspdf";
import { dateLabel } from "./kpi";
import { weekEnd } from "./manualEntry";
import { drawLogo } from "./pdfLogo";
import { addDays } from "./posts";
import { accentFrom } from "./theme";

type Common = {
  brandName: string;
  exportDate?: string; // YYYY-MM-DD
  watermark?: boolean; // palier Gratuit
  color?: string | null;
  footer?: string; // nom au pied de page (marque blanche : nom de l'agence, vide = rien)
  logo?: string | null;
};
export type PdfPillar = { name: string | null; description: string | null; examples: string[] | null; pct: number | null };
export type PdfLine = {
  channel: string | null;
  period_start: string | null;
  period_end: string | null;
  entries: { week_number: number | null; theme: string | null; content_type: string | null; format: string | null; frequency: string | null; suggested_time: string | null }[];
};

const INK: [number, number, number] = [29, 29, 31];
const MUTED: [number, number, number] = [110, 110, 115];
const ROW_ALT: [number, number, number] = [245, 245, 247];
const MARGIN = 20;
const dmy = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

/** En-tête, pied de page et filigrane communs aux PDF remis au client. */
function frame(c: Common, title: string, orientation: "portrait" | "landscape") {
  const ACCENT = accentFrom(c.color).map(Math.round) as [number, number, number];
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const today = c.exportDate ?? new Date().toISOString().slice(0, 10);
  const logoSize = drawLogo(doc, c.logo, MARGIN, MARGIN - 6);
  const oy = logoSize ? logoSize.h + 2 : 0;
  doc.setFont("helvetica", "bold").setFontSize(16).setTextColor(...INK);
  doc.text(c.brandName, MARGIN, MARGIN + 4 + oy);
  doc.setFont("helvetica", "bold").setFontSize(11);
  doc.text(title, pageW - MARGIN, MARGIN + 2 + oy, { align: "right" });
  doc.setFont("helvetica", "normal").setFontSize(9).setTextColor(...MUTED);
  doc.text(`Exporté le ${dateLabel(today)}`, pageW - MARGIN, MARGIN + 8 + oy, { align: "right" });
  doc.setDrawColor(...ACCENT).setLineWidth(0.6);
  doc.line(MARGIN, MARGIN + 12 + oy, pageW - MARGIN, MARGIN + 12 + oy);
  const finish = () => {
    const total = doc.getNumberOfPages();
    for (let p = 1; p <= total; p++) {
      doc.setPage(p);
      doc.setDrawColor(210, 210, 215).setLineWidth(0.2);
      doc.line(MARGIN, pageH - 18, pageW - MARGIN, pageH - 18);
      doc.setFont("helvetica", "normal").setFontSize(8).setTextColor(...MUTED);
      doc.text(c.brandName, MARGIN, pageH - 12);
      const footer = c.footer ?? "Markodience";
      if (footer) doc.text(footer, pageW / 2, pageH - 12, { align: "center" });
      doc.text(`Page ${p} / ${total}`, pageW - MARGIN, pageH - 12, { align: "right" });
      if (c.watermark) {
        doc.setFontSize(8).setTextColor(160, 160, 165);
        doc.text("Généré avec Markodience - version gratuite", pageW / 2, pageH - 7, { align: "center" });
      }
    }
    return doc;
  };
  return { doc, ACCENT, pageW, pageH, y: MARGIN + 24 + oy, finish };
}

/** PDF des piliers de contenu : nom, part, description et exemples de chaque pilier. */
export function buildPillarsPdf(c: Common & { pillars: PdfPillar[] }): jsPDF {
  const f = frame(c, "PILIERS DE CONTENU", "portrait");
  const { doc, ACCENT, pageW, pageH, finish } = f;
  let y = f.y;
  const width = pageW - 2 * MARGIN;
  const ensure = (h: number) => {
    if (y + h > pageH - 25) { doc.addPage(); y = MARGIN; }
  };
  c.pillars.forEach((p, i) => {
    const desc = doc.setFont("helvetica", "normal").setFontSize(10.5).splitTextToSize(p.description?.trim() || "Sans description.", width - 6) as string[];
    const ex = (p.examples ?? []).map((e) => e.trim()).filter(Boolean).flatMap((e) => doc.splitTextToSize(`• ${e}`, width - 10) as string[]);
    ensure(14 + desc.length * 5 + (ex.length ? 6 + ex.length * 5 : 0));
    doc.setFillColor(...ACCENT).rect(MARGIN, y - 4.5, 1.4, 6, "F");
    doc.setFont("helvetica", "bold").setFontSize(12.5).setTextColor(...INK);
    doc.text(`${i + 1}. ${p.name?.trim() || "Pilier sans nom"}`, MARGIN + 4, y);
    if (typeof p.pct === "number") {
      doc.setFont("helvetica", "bold").setFontSize(11).setTextColor(...ACCENT);
      doc.text(`${Math.round(p.pct)} %`, pageW - MARGIN, y, { align: "right" });
    }
    y += 6;
    doc.setFont("helvetica", "normal").setFontSize(10.5).setTextColor(...INK);
    doc.text(desc, MARGIN + 4, y);
    y += desc.length * 5 + 2;
    if (ex.length) {
      doc.setFont("helvetica", "bold").setFontSize(9).setTextColor(...MUTED);
      doc.text("Exemples", MARGIN + 4, y);
      y += 5;
      doc.setFont("helvetica", "normal").setFontSize(10).setTextColor(...MUTED);
      doc.text(ex, MARGIN + 6, y);
      y += ex.length * 5;
    }
    y += 7;
  });
  return finish();
}

/** PDF de la ligne éditoriale : pour chaque réseau, un tableau des semaines avec leurs dates. */
export function buildEditorialPdf(c: Common & { lines: PdfLine[] }): jsPDF {
  const f = frame(c, "LIGNE ÉDITORIALE", "landscape");
  const { doc, ACCENT, pageH } = f;
  let y = f.y;
  for (const l of c.lines) {
    if (y + 30 > pageH - 25) { doc.addPage(); y = MARGIN; }
    doc.setFont("helvetica", "bold").setFontSize(13).setTextColor(...INK);
    doc.text(l.channel ?? "Réseau", MARGIN, y);
    if (l.period_start && l.period_end) {
      doc.setFont("helvetica", "normal").setFontSize(9).setTextColor(...MUTED);
      doc.text(`Du ${dmy(l.period_start)} au ${dmy(l.period_end)}`, MARGIN, y + 5);
    }
    const weeks = l.entries.filter((e) => typeof e.week_number === "number").sort((a, b) => (a.week_number as number) - (b.week_number as number));
    const body = weeks.map((e) => {
      const w = e.week_number as number;
      const dates = l.period_start ? `${dmy(addDays(l.period_start, (w - 1) * 7))} au ${dmy(weekEnd(l.period_start, w))}` : "";
      return [`S${w}`, dates, e.theme?.trim() || "À définir", e.content_type ?? "", e.format ?? "", e.frequency ?? "", e.suggested_time ?? ""];
    });
    autoTable(doc, {
      startY: y + 8,
      margin: { left: MARGIN, right: MARGIN, bottom: 25 },
      head: [["Sem.", "Dates", "Thème", "Type", "Format", "Fréquence", "Horaire"]],
      body: body.length ? body : [["", "", "Aucune semaine planifiée", "", "", "", ""]],
      styles: { font: "helvetica", fontSize: 9, textColor: INK, cellPadding: 2.5 },
      headStyles: { fillColor: ACCENT, textColor: 255, fontStyle: "bold" },
      alternateRowStyles: { fillColor: ROW_ALT },
      columnStyles: { 0: { cellWidth: 14 }, 1: { cellWidth: 44 } },
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 12;
  }
  return f.finish();
}

export type ExportOpts = { color?: string | null; logo?: string | null; watermark: boolean; footer: string };

