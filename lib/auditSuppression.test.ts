import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { afterDelete, deleteAudit } from "./auditActions";

const rows = [
  { id: "a3", created_at: "2027-03-01", report_data: { score: 70 } },
  { id: "a2", created_at: "2027-02-01", report_data: { score: 60 } },
  { id: "a1", created_at: "2027-01-01", report_data: { score: 50 } },
];

function fakeDb(o: { rowError?: boolean; files?: string[] } = {}) {
  const log: string[] = [];
  return {
    log,
    db: {
      storage: { from: (b: string) => ({
        list: async (dir: string) => { log.push(`list ${b} ${dir}`); return { data: (o.files ?? []).map((name) => ({ name })), error: null }; },
        remove: async (paths: string[]) => { log.push(`remove ${b} ${paths.join(",")}`); return { data: [], error: null }; },
      }) },
      from: (t: string) => ({ delete: () => ({ eq: (k: string, v: string) => ({ eq: async (k2: string, v2: string) => { log.push(`delete ${t} ${k}=${v} ${k2}=${v2}`); return { error: o.rowError ? { message: "refus" } : null }; } }) }) }),
    },
  };
}

describe("supprimer un audit", () => {
  it("supprime la ligne de l'audit et ses fichiers envoyés", async () => {
    const f = fakeDb({ files: ["01-capture.png", "02-stats.pdf"] });
    expect(await deleteAudit(f.db as never, "b1", "a2")).toEqual({ ok: true });
    expect(f.log).toContain("list audits b1/a2");
    expect(f.log).toContain("remove audits b1/a2/01-capture.png,b1/a2/02-stats.pdf");
    expect(f.log).toContain("delete audits id=a2 brand_profile_id=b1");
  });

  it("une grille sans fichier : seule la ligne est supprimée", async () => {
    const f = fakeDb();
    expect(await deleteAudit(f.db as never, "b1", "a1")).toEqual({ ok: true });
    expect(f.log.some((l) => l.startsWith("remove"))).toBe(false);
  });

  it("suppression refusée : un message, l'audit reste", async () => {
    const r = await deleteAudit(fakeDb({ rowError: true }).db as never, "b1", "a2");
    expect(r).toEqual({ ok: false, error: expect.stringMatching(/n'a pas pu être supprimé/) });
  });

  it("la liste et le résultat affiché suivent", () => {
    expect(afterDelete(rows, rows[1], "a2")).toEqual({ audits: [rows[0], rows[2]], current: rows[0] });
    expect(afterDelete(rows, rows[0], "a2")).toEqual({ audits: [rows[0], rows[2]], current: rows[0] });
    expect(afterDelete([rows[0]], rows[0], "a3")).toEqual({ audits: [], current: null });
    expect(afterDelete(rows, null, "a1").current).toBeNull();
  });

  it("chaque audit de l'historique a un bouton Supprimer avec confirmation", () => {
    const src = readFileSync(join(process.cwd(), "components/AuditTab.tsx"), "utf8");
    expect(src).toMatch(/aria-label=\{`Supprimer l'audit du \$\{dateFr\(a\.created_at\)\}`\}/);
    expect(src).toMatch(/window\.confirm\("Supprimer cet audit/);
  });
});
