import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { organicRead } from "./plan/schemas";
import { sanitizeLevers, saveOrganic } from "./strategyEdit";
import { FREQ_LABEL, KPI_CHOICES, normalizeLever } from "./organicLever";

const full = { title: "Répondre aux commentaires", why: "Montrer qu'on écoute", action: "Répondre à chaque commentaire", network: "Facebook", frequency: "weekly", due: "2027-01-15", kpi: "Engagement" };

describe("réseau, fréquence, échéance et indicateur visé", () => {
  it("un levier complet est relu avec les mêmes valeurs, après lecture et enregistrement", async () => {
    const read = organicRead.parse({ levers: [{ ...full, frequency: "once" }] });
    expect(normalizeLever(read.levers[0])).toEqual({ ...full, frequency: "once" });
    expect(sanitizeLevers([normalizeLever({ ...full, frequency: "once" })])[0]).toEqual({ ...full, frequency: "once" });
    const rows: Record<string, unknown>[] = [];
    const db = { from: () => ({ upsert: async (row: Record<string, unknown>) => { rows.push(row); return { error: null }; } }) };
    await saveOrganic(db as never, "b1", [normalizeLever({ ...full, frequency: "monthly", due: "" })], []);
    expect((rows[0].organic as { levers: unknown[] }).levers[0]).toEqual({ ...full, frequency: "monthly", due: "" });
  });

  it("un levier ancien prend les valeurs par défaut", () => {
    const old = organicRead.parse({ levers: [{ title: "Live", action: "Faire un live" }] }).levers[0];
    expect(normalizeLever(old)).toEqual({ title: "Live", why: "", action: "Faire un live", network: "", frequency: "once", due: "", kpi: "" });
  });

  it("valeurs refusées ramenées au défaut ; échéance ignorée pour une action répétée", () => {
    expect(normalizeLever({ ...full, frequency: "parfois" }).frequency).toBe("once");
    expect(normalizeLever({ ...full, frequency: "once", due: "15/01/2027" }).due).toBe("");
    expect(normalizeLever({ ...full, frequency: "daily", due: "2027-01-15" }).due).toBe("");
  });

  it("listes proposées à l'écran", () => {
    expect(FREQ_LABEL).toEqual({ once: "Une fois", daily: "Chaque jour", weekly: "Chaque semaine", monthly: "Chaque mois" });
    expect(KPI_CHOICES).toEqual(["Portée", "Engagement", "Nouveaux abonnés", "Publications faites"]);
    const src = readFileSync(join(process.cwd(), "components/OrganicTab.tsx"), "utf8");
    for (const s of ["Tous les réseaux", "Fréquence", "Échéance", "Indicateur visé", "Autre (à écrire)"]) expect(src).toContain(s);
    expect(src).toMatch(/type="date"/);
    expect(src).toMatch(/\[\.\.\.CHANNELS/);
    expect(src).toContain('<option value="">Aucun</option>');
    expect(src).toMatch(/\(l\.frequency \?\? "once"\) === "once" && \(/);
    // « Autre » n'enregistre rien tant que l'indicateur n'est pas écrit, et la saisie ne fait pas disparaître le champ.
    expect(src).not.toContain('"À préciser" : e.target.value');
    expect(src).toMatch(/if \(e\.target\.value === "__autre"\) return setOtherKpi/);
  });
});
