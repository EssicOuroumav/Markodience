import { POST_STATUS_LABEL, type PostStatus } from "./posts";

/** Export du calendrier : CSV au point-virgule (Excel en français, Google Sheets) et ICS (agenda). */
type Opt = string | null | undefined;
export type ExportPost = { id: string; scheduled_date?: Opt; channel?: Opt; pillar?: Opt; format?: Opt; idea?: Opt; hook?: Opt; caption?: Opt; status: string };

export const CSV_HEADER = ["date", "réseau", "pilier", "format", "idée", "accroche", "légende", "statut"] as const;

// Une cellule qui commence par =, +, - ou @ serait lue comme une formule par un tableur.
const safe = (v: string) => (/^[=+\-@\t\r]/.test(v) ? `'${v}` : v);
const cell = (v: string | null | undefined) => {
  const s = safe(v ?? "");
  return /[";,\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const statusLabel = (s: string) => POST_STATUS_LABEL[s as PostStatus] ?? s;

export function postsToCsv(posts: ExportPost[]): string {
  const lines = [CSV_HEADER.join(";")];
  for (const p of posts) lines.push([p.scheduled_date, p.channel, p.pillar, p.format, p.idea, p.hook, p.caption, statusLabel(p.status)].map(cell).join(";"));
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

const icsText = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const ymd = (d: string) => d.replace(/-/g, "");
const nextDay = (d: string) => {
  const [y, m, day] = d.split("-").map(Number);
  const n = new Date(Date.UTC(y, m - 1, day + 1));
  return `${n.getUTCFullYear()}${String(n.getUTCMonth() + 1).padStart(2, "0")}${String(n.getUTCDate()).padStart(2, "0")}`;
};
// Lignes de plus de 75 octets repliées, comme le demande le format ICS.
const fold = (line: string) => {
  const out: string[] = [];
  let cur = "";
  for (const ch of line) {
    if (new TextEncoder().encode(cur + ch).length > 74) { out.push(cur); cur = ` ${ch}`; } else cur += ch;
  }
  out.push(cur);
  return out.join("\r\n");
};

export function postsToIcs(posts: ExportPost[], brandName: string, now = new Date()): string {
  const stamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Markodience//Calendrier//FR", "CALSCALE:GREGORIAN", `X-WR-CALNAME:${icsText(`Publications ${brandName}`)}`];
  for (const p of posts) {
    if (!p.scheduled_date || !/^\d{4}-\d{2}-\d{2}$/.test(p.scheduled_date)) continue;
    const title = [p.channel, p.idea || p.hook || "Publication"].filter(Boolean).join(" : ");
    const desc = [p.pillar && `Pilier : ${p.pillar}`, p.format && `Format : ${p.format}`, p.hook && `Accroche : ${p.hook}`, p.caption && `Légende : ${p.caption}`, `Statut : ${statusLabel(p.status)}`].filter(Boolean).join("\n");
    lines.push("BEGIN:VEVENT", `UID:${p.id}@markodience`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${ymd(p.scheduled_date)}`, `DTEND;VALUE=DATE:${nextDay(p.scheduled_date)}`, `SUMMARY:${icsText(title)}`, `DESCRIPTION:${icsText(desc)}`, "END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return `${lines.map(fold).join("\r\n")}\r\n`;
}

export function exportPosts(posts: ExportPost[], kind: "csv" | "ics", brandName: string): { ok: true; content: string; mime: string; ext: string } | { ok: false; error: string } {
  if (posts.length === 0) return { ok: false, error: "Aucune publication à exporter" };
  if (kind === "ics" && !posts.some((p) => p.scheduled_date && /^\d{4}-\d{2}-\d{2}$/.test(p.scheduled_date))) return { ok: false, error: "Aucune publication datée à exporter dans l'agenda" };
  return kind === "csv"
    ? { ok: true, content: postsToCsv(posts), mime: "text/csv;charset=utf-8", ext: "csv" }
    : { ok: true, content: postsToIcs(posts, brandName), mime: "text/calendar;charset=utf-8", ext: "ics" };
}

/** Filtres de l'écran Calendrier (réseau, statut, pilier) : ce qui est affiché est ce qui est exporté. */
export function filterPosts<T extends { channel?: Opt; status: string; pillar?: Opt }>(posts: T[], f: { channel: string; status: string; pillar: string }): T[] {
  return posts.filter((p) => (!f.channel || p.channel === f.channel) && (f.status === "all" || p.status === f.status) && (!f.pillar || p.pillar === f.pillar));
}
