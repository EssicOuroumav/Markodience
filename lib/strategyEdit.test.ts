import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { addLever, MAX_LEVERS, moveLever, removeLever, saveOrganic, updateLever, updateNetworkProfile, type Lever } from "./strategyEdit";
import { networkRead, organicRead } from "./plan/schemas";
import type { Db } from "./manualEntry";

type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/** Base en mémoire pour brand_strategy : lecture d'une ligne et upsert. */
function strategyDb(seed?: Row, opts: { deny?: boolean } = {}) {
  const rows: Row[] = seed ? [JSON.parse(JSON.stringify(seed))] : [];
  const db = {
    from() {
      return {
        select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: rows[0] ? JSON.parse(JSON.stringify(rows[0])) : null, error: null }) }) }),
        async upsert(row: Row) {
          if (opts.deny) return { error: { code: "42501" } };
          if (rows[0]) Object.assign(rows[0], row); else rows.push({ ...row });
          return { error: null };
        },
      };
    },
  } as unknown as Db;
  return { db, rows };
}

const L = (title: string): Lever => ({ title, why: `pourquoi ${title}`, action: `action ${title}` });

describe("leviers organiques : liste modifiable à la main", () => {
  it("ajoute un levier à la fin, sans toucher aux actions cochées", () => {
    const r = addLever([L("A"), L("B")], [0], L("C"));
    expect(r.levers.map((l) => l.title)).toEqual(["A", "B", "C"]);
    expect(r.done).toEqual([0]);
  });
  it("modifie un levier sans changer ce qui est coché", () => {
    const r = updateLever([L("A"), L("B")], 1, { why: "Nouveau pourquoi" });
    expect(r[1]).toMatchObject({ title: "B", why: "Nouveau pourquoi", action: "action B" });
  });
  it("supprime un levier : les cases cochées suivent leurs leviers", () => {
    const r = removeLever([L("A"), L("B"), L("C"), L("D")], [0, 2, 3], 1);
    expect(r.levers.map((l) => l.title)).toEqual(["A", "C", "D"]);
    expect(r.done).toEqual([0, 1, 2]); // A, C, D étaient cochés ; B ne l'était pas
  });
  it("supprimer un levier coché retire sa case", () => {
    const r = removeLever([L("A"), L("B")], [0, 1], 0);
    expect(r.levers.map((l) => l.title)).toEqual(["B"]);
    expect(r.done).toEqual([0]);
  });
  it("réordonne : les cases cochées suivent leurs leviers", () => {
    const r = moveLever([L("A"), L("B"), L("C")], [0], 0, 1);
    expect(r.levers.map((l) => l.title)).toEqual(["B", "A", "C"]);
    expect(r.done).toEqual([1]);
  });
  it("ne déplace pas au-delà des bords", () => {
    const r = moveLever([L("A"), L("B")], [1], 0, -1);
    expect(r.levers.map((l) => l.title)).toEqual(["A", "B"]);
    expect(r.done).toEqual([1]);
  });
});

describe("saveOrganic : enregistré sans IA, même sans plan construit", () => {
  it("crée la ligne de stratégie d'une marque sans plan, et la relit après rechargement", async () => {
    const { db, rows } = strategyDb();
    let r = addLever([], [], L("Répondre aux commentaires"));
    expect((await saveOrganic(db, "B1", r.levers, r.done)).ok).toBe(true);
    r = { levers: updateLever(r.levers, 0, { action: "Répondre sous 24 h" }), done: [0] };
    await saveOrganic(db, "B1", r.levers, r.done);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ brand_profile_id: "B1", organic_done: [0] });
    expect(rows[0].organic.levers[0]).toMatchObject({ title: "Répondre aux commentaires", action: "Répondre sous 24 h" });
    r = removeLever(r.levers, r.done, 0);
    await saveOrganic(db, "B1", r.levers, r.done);
    expect(rows[0].organic.levers).toEqual([]);
    expect(rows[0].organic_done).toEqual([]);
  });
  it("signale un refus de la base (palier gratuit)", async () => {
    const { db } = strategyDb(undefined, { deny: true });
    const r = await saveOrganic(db, "B1", [L("A")], []);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error).toMatch(/palier payant/);
  });
});

describe("updateNetworkProfile : fiche réseau modifiable à la main", () => {
  it("enregistre l'heure optimale d'Instagram et la garde après relecture, sans toucher aux autres réseaux", async () => {
    const { db, rows } = strategyDb({ brand_profile_id: "B1", networks: { Instagram: { profile: { network: "Instagram", headline: "H", lead: "L", frequency: "1/j", format: "Reel", best_hours: "12h", rules_title: "Règles", rules: [{ label: "a", text: "b" }], method: "M" } }, Facebook: { profile: { network: "Facebook" } } } });
    const r = await updateNetworkProfile(db, "B1", "Instagram", { best_hours: "19h" });
    expect(r.ok).toBe(true);
    expect(rows[0].networks.Instagram.profile).toMatchObject({ best_hours: "19h", frequency: "1/j", headline: "H", method: "M" });
    expect(rows[0].networks.Facebook.profile).toEqual({ network: "Facebook" });
  });
  it("crée la fiche d'un réseau créé à la main, lisible par l'écran même avec une seule règle", async () => {
    const { db, rows } = strategyDb();
    await updateNetworkProfile(db, "B1", "TikTok", { frequency: "3 par semaine", format: "Vidéo courte", best_hours: "20h", rules: [{ label: "Durée", text: "Moins de 30 secondes" }] });
    const p = rows[0].networks.TikTok.profile;
    expect(p).toMatchObject({ network: "TikTok", frequency: "3 par semaine", best_hours: "20h" });
    expect(networkRead.safeParse(p).success).toBe(true);
    expect(networkRead.parse(p).rules).toHaveLength(1);
  });
  it("une fiche réseau avec une seule règle est lue par l'écran Ligne éditoriale (schéma de lecture)", () => {
    const src = readFileSync(join(process.cwd(), "app", "dashboard", "editorial", "page.tsx"), "utf8");
    expect(src).toContain("networkRead");
  });
});

describe("écrans", () => {
  it("Stratégie organique s'ouvre sans plan et propose « Ajouter un levier »", () => {
    expect(readFileSync(join(process.cwd(), "app", "dashboard", "organic", "page.tsx"), "utf8")).not.toMatch(/Construire mon plan/);
    expect(readFileSync(join(process.cwd(), "components", "OrganicTab.tsx"), "utf8")).toContain("Ajouter un levier");
  });
  it("la Ligne éditoriale propose de modifier la fiche d'un réseau", () => {
    expect(readFileSync(join(process.cwd(), "components", "EditorialTab.tsx"), "utf8")).toContain("NetworkEditor");
  });
});

describe("garde-fous : jamais d'écriture qui ferait perdre la liste", () => {
  it("un titre ou une action vide est assaini avant l'écriture, la liste reste lisible", async () => {
    const { db, rows } = strategyDb();
    await saveOrganic(db, "B1", [{ title: "", why: "", action: "   " }, L("B")], []);
    expect(organicRead.safeParse(rows[0].organic).success).toBe(true);
    expect(rows[0].organic.levers[0].title.length).toBeGreaterThan(0);
  });
  it("refuse d'ajouter un levier au-delà de la limite", () => {
    const pleins = Array.from({ length: MAX_LEVERS }, (_, i) => L(String(i)));
    const r = addLever(pleins, [], L("de trop"));
    expect(r.levers).toHaveLength(MAX_LEVERS);
    expect(r.refused).toMatch(/40/);
  });
  it("l'écran restaure l'ancienne valeur plutôt que d'écrire un champ vide", () => {
    const src = readFileSync(join(process.cwd(), "components", "OrganicTab.tsx"), "utf8");
    expect(src).toMatch(/saved\.current/);
  });
});
