import { frequencyFromText } from "./organicLever";
import { addDays } from "./posts";
import type { Db } from "./manualEntry";
import { validatePlanImport, type ImportError, type ImportRows } from "./planImport";

export type ImportSummary = {
  pillars: number;
  networks: number;
  weeks: number;
  posts: number;
  organic: number;
  kpis: number;
  replacesPillars: number;
  replacesChannels: string[];
};

/** Aperçu avant écriture : contrôle le fichier (rien n'est écrit) et dit ce qui sera remplacé. */
export function previewImport(
  input: string,
  existing: { pillars: number; channels: string[] },
): { ok: true; rows: ImportRows; summary: ImportSummary } | { ok: false; errors: ImportError[] } {
  const r = validatePlanImport(input);
  if (!r.ok) return r;
  const imported = new Set(r.rows.lines.map((l) => l.channel.toLowerCase()));
  return {
    ok: true,
    rows: r.rows,
    summary: {
      ...r.rows.counts,
      organic: r.rows.organic.length,
      kpis: r.rows.kpis.length,
      replacesPillars: r.rows.pillars.length ? existing.pillars : 0,
      replacesChannels: existing.channels.filter((c) => imported.has(c.toLowerCase())),
    },
  };
}

type Row = Record<string, unknown>;
const norm = (s: unknown) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();
const chunk = <T,>(xs: T[], n: number) => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n));

/**
 * Écrit les lignes contrôlées. Remplacement après aperçu, sans doublon si on l'importe deux fois :
 * - piliers : remplacés ; lignes éditoriales des réseaux du fichier : remplacées ;
 * - publications : celles dont la légende est rédigée ou qui sont publiées sont conservées (et rattachées à la nouvelle semaine) ;
 *   les brouillons vides de la période sont remplacés ; une publication du fichier déjà présente (même réseau, date et idée) n'est pas recréée.
 * Les droits de la base (palier payant) ne sont pas contournés : la première écriture est réservée aux paliers payants, un refus arrête donc l'import avant toute suppression.
 * Ce n'est pas une transaction : en cas d'échec en cours de route, on relance l'import, qui est sans doublon.
 */
export async function applyImport(db: Db, brandId: string, rows: ImportRows): Promise<{ ok: true; counts: ImportRows["counts"] } | { ok: false; error: string }> {
  const fail = (what: string, code?: string) => ({
    ok: false as const,
    error: code === "42501" ? "Importer un plan demande un palier payant." : `L'import a échoué (${what}). Vous pouvez le relancer : il ne crée pas de doublon.`,
  });

  // 1) Fiche stratégie : fiches réseau, leviers organiques, plan d'indicateurs. C'est la première écriture : elle est réservée aux paliers payants,
  // donc un compte gratuit est refusé ici, avant que le moindre pilier ou la moindre publication soit touché. Elle ne supprime rien.
  if (rows.lines.length || rows.organic.length || rows.kpis.length) {
    const { data: cur } = await db.from("brand_strategy").select("networks").eq("brand_profile_id", brandId).maybeSingle();
    const networks = { ...(((cur as Row | null)?.networks as Record<string, unknown> | null) ?? {}) };
    for (const l of rows.lines) {
      const old = ((networks[l.channel] as Row | undefined)?.profile ?? {}) as Row;
      const pick = (v: string, key: string, fallback: string) => (v ? v : String(old[key] ?? fallback));
      networks[l.channel] = {
        ...((networks[l.channel] as Row | undefined) ?? {}),
        profile: {
          ...old,
          network: l.channel,
          headline: String(old.headline ?? l.channel),
          lead: String(old.lead ?? ""),
          frequency: pick(l.entries[0]?.frequency ?? "", "frequency", ""),
          format: pick(l.entries[0]?.format ?? "", "format", ""),
          best_hours: pick(l.entries[0]?.suggested_time ?? "", "best_hours", ""),
          rules_title: String(old.rules_title ?? "Règles"),
          rules: l.rules.length ? l.rules : (old.rules ?? []),
          method: String(old.method ?? ""),
        },
        ...(l.week_template.length ? { week_template: l.week_template } : {}),
        ...(l.series.length ? { series: l.series } : {}),
      };
    }
    const patch: Row = { brand_profile_id: brandId, networks };
    if (rows.organic.length) {
      patch.organic = {
        levers: rows.organic.map((o) => {
          const freq = frequencyFromText(o.frequency);
          // Fréquence non reconnue : le texte est gardé dans « Pourquoi » (s'il est libre) pour ne rien perdre.
          const why = o.why || (freq ? "" : o.frequency);
          return { title: o.name, why, action: o.action, frequency: freq ?? "once", network: o.network, kpi: o.kpi };
        }),
      };
      patch.organic_done = [];
    }
    if (rows.kpis.length) {
      patch.kpi_plan = {
        intro: "",
        rows: rows.kpis.map((k) => ({
          indicator: k.name,
          by_network: k.target === null ? [] : [{ network: "Tous", target: `${k.target}${k.unit ? ` ${k.unit}` : ""}` }],
          cadence: "mensuelle",
        })),
        cadences: [],
      };
    }
    const up = await db.from("brand_strategy").upsert(patch, { onConflict: "brand_profile_id" });
    if (up.error) return fail("fiche stratégie", up.error.code);
  }

  if (rows.pillars.length) {
    const del = await db.from("content_pillars").delete().eq("brand_profile_id", brandId);
    if (del.error) return fail("piliers", del.error.code);
    const ins = await db.from("content_pillars").insert(rows.pillars.map((p) => ({ brand_profile_id: brandId, ...p })));
    if (ins.error) return fail("piliers", ins.error.code);
  }
  if (rows.brand && (rows.brand.tone.do_list.length || rows.brand.tone.dont_list.length)) {
    const up = await db.from("tone_voice").upsert({ brand_profile_id: brandId, ...rows.brand.tone }, { onConflict: "brand_profile_id" });
    if (up.error) return fail("tonalité", up.error.code);
  }

  for (const line of rows.lines) {
    // Publications de ce réseau déjà rédigées, à valider, programmées ou publiées : conservées.
    const { data: all, error: selErr } = await db.from("posts").select("id, scheduled_date, idea, caption, status").eq("brand_profile_id", brandId).eq("channel", line.channel);
    if (selErr) return fail(line.channel, selErr.code);
    const kept = ((all ?? []) as Row[]).filter((p) => p.status !== "brouillon" || String(p.caption ?? "").trim() !== "");

    const delPosts = await db
      .from("posts")
      .delete()
      .eq("brand_profile_id", brandId)
      .eq("channel", line.channel)
      .eq("status", "brouillon")
      .gte("scheduled_date", line.period_start)
      .lte("scheduled_date", line.period_end)
      .or("caption.is.null,caption.eq.");
    if (delPosts.error) return fail(`publications ${line.channel}`, delPosts.error.code);
    const delLine = await db.from("editorial_lines").delete().eq("brand_profile_id", brandId).eq("channel", line.channel);
    if (delLine.error) return fail(line.channel, delLine.error.code);

    const { data: created, error: lErr } = await db
      .from("editorial_lines")
      .insert({ brand_profile_id: brandId, channel: line.channel, period_start: line.period_start, period_end: line.period_end })
      .select("id")
      .single();
    if (lErr || !created) return fail(line.channel, lErr?.code);
    const { data: entries, error: eErr } = await db.from("editorial_entries").insert(line.entries.map((e) => ({ editorial_line_id: (created as Row).id, ...e }))).select("id, week_number");
    if (eErr || !entries) return fail(line.channel, eErr?.code);
    const entryOf = new Map((entries as Row[]).map((e) => [e.week_number as number, e.id as string]));

    // Rattache les publications conservées à la semaine qui contient leur date.
    for (const k of kept) {
      const date = String(k.scheduled_date ?? "");
      const week = line.entries.find((e) => {
        const start = addDays(line.period_start, (e.week_number - 1) * 7);
        return date >= start && date <= addDays(start, 6);
      });
      const entryId = week ? entryOf.get(week.week_number) : undefined;
      if (entryId) await db.from("posts").update({ editorial_entry_id: entryId }).eq("id", k.id);
    }

    const keptKeys = new Set(kept.map((k) => `${k.scheduled_date}|${norm(k.idea)}`));
    const fresh = line.posts.filter((p) => !keptKeys.has(`${p.scheduled_date}|${norm(p.idea)}`));
    for (const part of chunk(fresh, 150)) {
      const { error: pErr } = await db.from("posts").insert(
        part.map(({ week_number, ...p }) => ({ brand_profile_id: brandId, editorial_entry_id: entryOf.get(week_number) ?? null, status: "brouillon", ...p })),
      );
      if (pErr) return fail(`publications ${line.channel}`, pErr.code);
    }
  }

  if (rows.kpis.length) {
    const { data: defs } = await db.from("kpi_definitions").select("name").eq("brand_profile_id", brandId);
    const have = new Set(((defs ?? []) as Row[]).map((d) => norm(d.name)));
    const add = rows.kpis.filter((k) => !have.has(norm(k.name)));
    if (add.length) {
      const ins = await db.from("kpi_definitions").insert(add.map((k, i) => ({ brand_profile_id: brandId, name: k.name.slice(0, 120), unit: k.unit.slice(0, 20), target: k.target, position: have.size + i })));
      if (ins.error) return fail("indicateurs", ins.error.code);
    }
  }

  return { ok: true, counts: rows.counts };
}
