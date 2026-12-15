import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { applyImport, previewImport } from "./planImportApply";
import { kpiRead, kpiStage, networkRead, networkStage, organicRead, organicStage } from "./plan/schemas";
import type { Db } from "./manualEntry";

const exemple = readFileSync(join(process.cwd(), "docs", "exemple-import-plan.json"), "utf8");
type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/** Mini base en mémoire : assez de requêtes pour rejouer l'import (select, insert, update, upsert, delete, filtres). */
function memDb(seed: Record<string, Row[]> = {}, opts: { denyDelete?: string[]; denyWrite?: string[] } = {}) {
  const t: Record<string, Row[]> = {
    content_pillars: [], tone_voice: [], editorial_lines: [], editorial_entries: [], posts: [], brand_strategy: [], kpi_definitions: [],
    ...JSON.parse(JSON.stringify(seed)),
  };
  let n = 0;
  const id = (p: string) => `${p}-${++n}`;
  function query(table: string, mode: "select" | "delete" | "update", patch?: Row) {
    const filters: ((r: Row) => boolean)[] = [];
    const run = async () => {
      if (mode === "delete" && opts.denyDelete?.includes(table)) return { data: null, error: { code: "42501" } };
      const hit = t[table].filter((r) => filters.every((f) => f(r)));
      if (mode === "delete") {
        t[table] = t[table].filter((r) => !hit.includes(r));
        if (table === "editorial_lines") {
          const gone = hit.map((l) => l.id);
          const entries = t.editorial_entries.filter((e) => gone.includes(e.editorial_line_id)).map((e) => e.id);
          t.editorial_entries = t.editorial_entries.filter((e) => !gone.includes(e.editorial_line_id));
          t.posts.forEach((p) => { if (entries.includes(p.editorial_entry_id)) p.editorial_entry_id = null; });
        }
        return { data: null, error: null };
      }
      if (mode === "update") { hit.forEach((r) => Object.assign(r, patch)); return { data: null, error: null }; }
      return { data: hit.map((r) => ({ ...r })), error: null };
    };
    const b: any = { // eslint-disable-line @typescript-eslint/no-explicit-any
      eq: (c: string, v: unknown) => (filters.push((r) => r[c] === v), b),
      neq: (c: string, v: unknown) => (filters.push((r) => r[c] !== v), b),
      gte: (c: string, v: string) => (filters.push((r) => r[c] >= v), b),
      lte: (c: string, v: string) => (filters.push((r) => r[c] <= v), b),
      in: (c: string, vs: unknown[]) => (filters.push((r) => vs.includes(r[c])), b),
      or: (s: string) => {
        if (s !== "caption.is.null,caption.eq.") throw new Error(`filtre or inattendu : ${s}`);
        filters.push((r) => r.caption == null || r.caption === "");
        return b;
      },
      select: () => b,
      maybeSingle: async () => ({ data: (await run()).data?.[0] ?? null, error: null }),
      single: async () => ({ data: (await run()).data?.[0] ?? null, error: null }),
      then: (res: (v: unknown) => unknown, rej?: (e: unknown) => unknown) => run().then(res, rej),
    };
    return b;
  }
  const db = {
    from(table: string) {
      return {
        select: () => query(table, "select"),
        delete: () => query(table, "delete"),
        update: (patch: Row) => query(table, "update", patch),
        insert(rows: Row | Row[]) {
          if (opts.denyWrite?.includes(table)) {
            const err: any = { select: () => err, single: async () => ({ data: null, error: { code: "42501" } }), then: (r: (v: unknown) => unknown) => Promise.resolve({ data: null, error: { code: "42501" } }).then(r) }; // eslint-disable-line @typescript-eslint/no-explicit-any
            return err;
          }
          const list = (Array.isArray(rows) ? rows : [rows]).map((r) => ({ id: id(table), ...r }));
          t[table].push(...list);
          const res = { data: list, error: null };
          const b: any = { select: () => b, single: async () => ({ data: list[0], error: null }), then: (r: (v: unknown) => unknown) => Promise.resolve(res).then(r) }; // eslint-disable-line @typescript-eslint/no-explicit-any
          return b;
        },
        async upsert(row: Row, o?: { onConflict?: string }) {
          if (opts.denyWrite?.includes(table)) return { error: { code: "42501" } };
          const k = o?.onConflict ?? "id";
          const cur = t[table].find((r) => r[k] === row[k]);
          if (cur) Object.assign(cur, row); else t[table].push({ id: id(table), ...row });
          return { error: null };
        },
      };
    },
  } as unknown as Db;
  return { db, t };
}

const apercu = () => {
  const p = previewImport(exemple, { pillars: 0, channels: [] });
  if (!p.ok) throw new Error("exemple refusé");
  return p;
};

describe("importer le fichier exemple", () => {
  it("sur une marque neuve : piliers, réseaux, semaines, publications, leviers et indicateurs avec les bons nombres", async () => {
    const { db, t } = memDb();
    const r = await applyImport(db, "B1", apercu().rows);
    expect(r.ok).toBe(true);
    expect(t.content_pillars).toHaveLength(4);
    expect(t.editorial_lines.map((l) => l.channel).sort()).toEqual(["Facebook", "Instagram"]);
    expect(t.editorial_entries).toHaveLength(3);
    expect(t.posts).toHaveLength(7);
    expect(t.posts.every((p) => p.editorial_entry_id && p.brand_profile_id === "B1")).toBe(true);
    const strat = t.brand_strategy[0];
    expect(strat.organic.levers).toHaveLength(2);
    expect(strat.networks.Instagram.profile.rules).toHaveLength(1);
    expect(t.kpi_definitions).toHaveLength(2);
    expect(t.tone_voice[0].do_list).toContain("Parler simplement");
  });

  it("le fichier lu par les écrans : fiche réseau à 1 règle, 2 leviers et 2 indicateurs sont lisibles", async () => {
    const { db, t } = memDb();
    await applyImport(db, "B1", apercu().rows);
    const s = t.brand_strategy[0];
    expect(networkRead.safeParse(s.networks.Instagram.profile).success).toBe(true);
    expect(organicRead.safeParse(s.organic).success).toBe(true);
    expect(kpiRead.safeParse(s.kpi_plan).success).toBe(true);
  });

  it("un second import du même fichier ne crée aucun doublon", async () => {
    const { db, t } = memDb();
    await applyImport(db, "B1", apercu().rows);
    await applyImport(db, "B1", apercu().rows);
    expect(t.content_pillars).toHaveLength(4);
    expect(t.editorial_lines).toHaveLength(2);
    expect(t.editorial_entries).toHaveLength(3);
    expect(t.posts).toHaveLength(7);
    expect(t.kpi_definitions).toHaveLength(2);
    expect(t.brand_strategy).toHaveLength(1);
  });

  it("conserve une publication rédigée ou publiée de la même semaine, sans la dupliquer", async () => {
    const { db, t } = memDb({
      posts: [
        { id: "P-redigee", brand_profile_id: "B1", channel: "Instagram", scheduled_date: "2027-03-04", idea: "Refonte d'une enseigne de quartier", caption: "Texte déjà rédigé", status: "brouillon", editorial_entry_id: null },
        { id: "P-publiee", brand_profile_id: "B1", channel: "Instagram", scheduled_date: "2027-03-02", idea: "Autre idée", caption: "", status: "publie", editorial_entry_id: null },
        { id: "P-vide", brand_profile_id: "B1", channel: "Instagram", scheduled_date: "2027-03-03", idea: "Ancien brouillon vide", caption: "", status: "brouillon", editorial_entry_id: null },
      ],
    });
    await applyImport(db, "B1", apercu().rows);
    const ids = t.posts.map((p) => p.id);
    expect(ids).toContain("P-redigee");
    expect(ids).toContain("P-publiee");
    expect(ids).not.toContain("P-vide");
    expect(t.posts.filter((p) => p.idea === "Refonte d'une enseigne de quartier")).toHaveLength(1);
    expect(t.posts).toHaveLength(8); // 7 du fichier (dont 1 déjà rédigée, non dupliquée) + la publiée
    expect(t.posts.find((p) => p.id === "P-redigee")?.editorial_entry_id).toBeTruthy();
  });

  it("palier gratuit : la base refuse, rien n'est écrit et le message parle du palier payant", async () => {
    // Le palier gratuit n'écrit pas dans la fiche stratégie ni dans la ligne éditoriale (règles de la base) ; piliers et tonalité sont libres.
    const seed = {
      content_pillars: [{ id: "old-1", brand_profile_id: "B1", name: "Ancien pilier", pct: 100 }],
      posts: [{ id: "old-post", brand_profile_id: "B1", channel: "Instagram", scheduled_date: "2027-03-03", idea: "Brouillon vide", caption: "", status: "brouillon", editorial_entry_id: null }],
    };
    const { db, t } = memDb(seed, { denyWrite: ["brand_strategy", "editorial_lines", "editorial_entries"] });
    const r = await applyImport(db, "B1", apercu().rows);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error).toMatch(/palier payant/);
    // Rien n'a été supprimé ni remplacé avant le refus.
    expect(t.content_pillars.map((p) => p.id)).toEqual(["old-1"]);
    expect(t.posts.map((p) => p.id)).toEqual(["old-post"]);
    expect(t.editorial_lines).toHaveLength(0);
    expect(t.kpi_definitions).toHaveLength(0);
  });
});

describe("aperçu avant import", () => {
  it("annonce les nombres et ce qui sera remplacé ou conservé", () => {
    const p = previewImport(exemple, { pillars: 3, channels: ["Instagram", "TikTok"] });
    expect(p.ok).toBe(true);
    if (!p.ok) return;
    expect(p.summary).toMatchObject({ pillars: 4, networks: 2, weeks: 3, posts: 7, organic: 2, kpis: 2, replacesPillars: 3, replacesChannels: ["Instagram"] });
  });

  it("un fichier invalide : erreurs en clair, aucune écriture possible", () => {
    const p = previewImport("{ pas du json", { pillars: 0, channels: [] });
    expect(p.ok).toBe(false);
    expect(!p.ok && p.errors[0].message).toMatch(/JSON/);
  });
});

describe("l'import n'appelle pas l'IA et les lectures strictes de l'IA ne changent pas", () => {
  it("le panneau n'importe ni l'API d'IA ni le quota", () => {
    const src = readFileSync(join(process.cwd(), "components", "ImportPlanPanel.tsx"), "utf8");
    expect(src).not.toMatch(/callGenerate|\/api\/generate|lib\/api/);
    expect(src).toContain("Importer un plan");
  });
  it("les schémas stricts de génération gardent leurs minimums", () => {
    expect(organicStage.safeParse({ levers: [{ title: "a", why: "b", action: "c" }] }).success).toBe(false);
    const net = (n: number) => ({ network: "x", headline: "x", lead: "x", frequency: "x", format: "x", best_hours: "x", rules_title: "x", rules: Array.from({ length: n }, () => ({ label: "a", text: "b" })), method: "x" });
    expect(networkStage.safeParse(net(3)).success).toBe(false);
    expect(networkStage.safeParse(net(4)).success).toBe(true);
    const kpi = (n: number) => ({ intro: "x", rows: Array.from({ length: n }, () => ({ indicator: "a", by_network: [{ network: "n", target: "t" }], cadence: "c" })), cadences: [{ title: "a", text: "b" }, { title: "c", text: "d" }] });
    expect(kpiStage.safeParse(kpi(3)).success).toBe(false);
    expect(kpiStage.safeParse(kpi(4)).success).toBe(true);
  });
  it("les schémas de lecture acceptent un plan importé plus court", () => {
    expect(organicRead.safeParse({ levers: [{ title: "a", why: "", action: "c" }] }).success).toBe(true);
  });

  it("conserve aussi une publication à valider ou programmée sans légende, sans la dupliquer", async () => {
    const { db, t } = memDb({
      posts: [
        { id: "P-valider", brand_profile_id: "B1", channel: "Instagram", scheduled_date: "2027-03-04", idea: "Refonte d'une enseigne de quartier", caption: "", status: "a_valider", editorial_entry_id: null },
        { id: "P-prog", brand_profile_id: "B1", channel: "Instagram", scheduled_date: "2027-03-08", idea: "Réserver sa place pour avril", caption: "", status: "programme", editorial_entry_id: null },
      ],
    });
    await applyImport(db, "B1", apercu().rows);
    expect(t.posts.filter((p) => p.idea === "Refonte d'une enseigne de quartier")).toHaveLength(1);
    expect(t.posts.filter((p) => p.idea === "Réserver sa place pour avril")).toHaveLength(1);
    expect(t.posts).toHaveLength(7);
  });

  it("complète une fiche réseau existante sans effacer ses textes", async () => {
    const { db, t } = memDb({
      brand_strategy: [{ id: "S1", brand_profile_id: "B1", networks: { Instagram: { profile: { network: "Instagram", headline: "Titre écrit à la main", lead: "Chapeau existant", method: "Méthode existante", frequency: "1 par jour", rules: [] } } } }],
    });
    await applyImport(db, "B1", apercu().rows);
    const p = t.brand_strategy[0].networks.Instagram.profile;
    expect(p.headline).toBe("Titre écrit à la main");
    expect(p.lead).toBe("Chapeau existant");
    expect(p.method).toBe("Méthode existante");
    expect(p.frequency).toBe("4 publications par semaine");
    expect(p.rules).toHaveLength(1);
  });
});
