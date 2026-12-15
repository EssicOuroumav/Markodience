import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { AUDIT_CRITERIA, gridReport, saveGridAudit } from "./auditGrid";
import { auditOutput } from "./ai/schemas";
import { auditScoreParts, auditSeries } from "./auditTrend";
import type { Db } from "./manualEntry";

const all = (n: number) => Object.fromEntries(AUDIT_CRITERIA.map((c) => [c.id, n]));

describe("grille d'audit à la main", () => {
  it("8 critères", () => {
    expect(AUDIT_CRITERIA).toHaveLength(8);
    expect(AUDIT_CRITERIA.map((c) => c.label)).toEqual([
      "Profil et logo", "Présentation", "Appel à l'action", "Régularité", "Qualité visuelle", "Cohérence avec le ton", "Réponses aux messages", "Preuves et avis",
    ]);
  });

  it("8 critères notés 4 : 80 sur 100, au format de l'audit par IA, avec le réseau", () => {
    const r = gridReport("Instagram", all(4));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.report.score).toBe(80);
    expect(r.report.network).toBe("Instagram");
    expect(auditOutput.safeParse(r.report).success).toBe(true);
  });

  it("les priorités citent les critères les plus bas, du plus bas au plus haut", () => {
    const notes = { ...all(4), reponses: 0, cta: 1, regularite: 2 };
    const r = gridReport("Instagram", notes);
    if (!r.ok) throw new Error("refusé");
    expect(r.report.improvements.map((i) => i.title).slice(0, 3)).toEqual(["Réponses aux messages", "Appel à l'action", "Régularité"]);
    expect(r.report.improvements[0].priority).toBe("eleve");
    expect(r.report.improvements.every((i) => !["Profil et logo"].includes(i.title))).toBe(true);
  });

  it("refuse une note de 6, une note négative ou décimale, et un critère non noté", () => {
    expect(gridReport("Instagram", { ...all(4), profil: 6 })).toMatchObject({ ok: false });
    expect(gridReport("Instagram", { ...all(4), profil: -1 })).toMatchObject({ ok: false });
    expect(gridReport("Instagram", { ...all(4), profil: 2.5 })).toMatchObject({ ok: false });
    const missing: Record<string, number> = all(4);
    delete missing.avis;
    const r = gridReport("Instagram", missing);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error).toMatch(/Preuves et avis/);
  });

  it("refuse un réseau inconnu", () => {
    expect(gridReport("MySpace", all(4))).toMatchObject({ ok: false });
  });
});

describe("enregistrement et suivi dans le temps", () => {
  function fakeDb(deny = false) {
    const rows: Record<string, unknown>[] = [];
    let n = 0;
    const db = {
      from: () => ({
        insert: (row: Record<string, unknown>) => ({
          select: () => ({
            single: async () => {
              if (deny) return { data: null, error: { code: "42501" } };
              const saved = { id: `a${++n}`, created_at: `2027-03-0${n}T10:00:00Z`, ...row };
              rows.push(saved);
              return { data: saved, error: null };
            },
          }),
        }),
      }),
    } as unknown as Db;
    return { db, rows };
  }

  it("deux grilles successives pour Instagram, 80 puis 90 : dernier score 90 et +10", async () => {
    const { db, rows } = fakeDb();
    await saveGridAudit(db, "B1", "Instagram", all(4));
    await saveGridAudit(db, "B1", "Instagram", { ...all(4), profil: 5, presentation: 5, cta: 5, visuel: 5 });
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ brand_profile_id: "B1" });
    const s = auditSeries(rows as { id: string; created_at: string; report_data: unknown }[]);
    expect(s[0]).toMatchObject({ network: "Instagram", delta: 10, last: { score: 90 } });
    expect(auditScoreParts(s)).toEqual([{ network: "Instagram", text: "Instagram 90/100 (+10)", tone: "up" }]);
  });

  it("palier gratuit : refus avec le message habituel", async () => {
    const { db } = fakeDb(true);
    const r = await saveGridAudit(db, "B1", "Instagram", all(4));
    expect(r).toMatchObject({ ok: false });
    expect(!r.ok && r.error).toMatch(/palier payant/);
  });
});

describe("écrans", () => {
  it("l'Audit propose la grille à la main, l'audit par IA reste proposé", () => {
    const src = readFileSync(join(process.cwd(), "components", "AuditTab.tsx"), "utf8");
    expect(src).toContain("Grille à la main");
    expect(src).toContain("callGenerate(");
  });
  it("Performance affiche le dernier score d'audit par réseau et son évolution", () => {
    const page = readFileSync(join(process.cwd(), "app", "dashboard", "kpi", "page.tsx"), "utf8");
    expect(page).toContain("auditSeries(");
    expect(page).toContain("auditScoreParts(auditBy)");
    expect(page).toContain("audits");
  });
});

describe("texte des scores d'audit", () => {
  it("un seul audit : pas d'évolution ; évolution nulle : +0 neutre ; baisse", () => {
    const pt = (score: number, i: number) => ({ id: `x${i}`, date: `2027-0${i}-01`, score });
    expect(auditScoreParts([{ network: "Facebook", points: [pt(70, 1)], delta: null, last: pt(70, 1) }])[0]).toMatchObject({ text: "Facebook 70/100", tone: "none" });
    expect(auditScoreParts([{ network: "Facebook", points: [], delta: 0, last: pt(70, 2) }])[0]).toMatchObject({ text: "Facebook 70/100 (0)", tone: "flat" });
    expect(auditScoreParts([{ network: "Facebook", points: [], delta: -5, last: pt(65, 2) }])[0]).toMatchObject({ text: "Facebook 65/100 (-5)", tone: "down" });
  });
});
