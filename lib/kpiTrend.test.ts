import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { causeOf, CAUSE_PREFIX, monthTrend, previousMonth, trendText } from "./kpiTrend";

const v = (month: string, value: number) => ({ month, value });

describe("évolution d'un indicateur par rapport au mois précédent", () => {
  it("120 puis 132 : +12 et +10 %", () => {
    const t = monthTrend([v("2027-02-01", 120), v("2027-03-01", 132)]);
    expect(t).toMatchObject({ kind: "trend", current: 132, previous: 120, delta: 12, pct: 10 });
    expect(trendText(t)).toBe("+12 (+10 %)");
  });
  it("baisse : 200 puis 150 donne -50 et -25 %", () => {
    const t = monthTrend([v("2027-02-01", 200), v("2027-03-01", 150)]);
    expect(trendText(t)).toBe("-50 (-25 %)");
  });
  it("sans valeur le mois précédent : « pas de mois précédent », aucune évolution", () => {
    const t = monthTrend([v("2027-03-01", 132)]);
    expect(t).toMatchObject({ kind: "no_previous", current: 132 });
    expect(trendText(t)).toBe("pas de mois précédent");
  });
  it("un trou d'un mois n'est pas pris pour le mois précédent", () => {
    const t = monthTrend([v("2027-01-01", 100), v("2027-03-01", 132)]);
    expect(t.kind).toBe("no_previous");
  });
  it("division par zéro : mois précédent à 0, évolution en valeur seulement", () => {
    const t = monthTrend([v("2027-02-01", 0), v("2027-03-01", 40)]);
    expect(t).toMatchObject({ kind: "trend", delta: 40, pct: null });
    expect(trendText(t)).toBe("+40 (pourcentage impossible : mois précédent à 0)");
  });
  it("aucune valeur : rien à afficher", () => {
    expect(monthTrend([]).kind).toBe("empty");
    expect(trendText(monthTrend([]))).toBe("aucune valeur");
  });
  it("stable : +0 (0 %) ; décimales arrondies ; ordre des mois indifférent", () => {
    expect(trendText(monthTrend([v("2027-03-01", 50), v("2027-02-01", 50)]))).toBe("+0 (0 %)");
    expect(trendText(monthTrend([v("2027-02-01", 3), v("2027-03-01", 4)]))).toBe("+1 (+33,3 %)");
  });
  it("prend le dernier mois saisi et le mois juste avant, y compris en janvier", () => {
    expect(previousMonth("2027-01-01")).toBe("2026-12-01");
    const t = monthTrend([v("2026-12-01", 10), v("2027-01-01", 15), v("2026-10-01", 99)]);
    expect(t).toMatchObject({ current: 15, previous: 10, delta: 5, pct: 50 });
  });
});

describe("case « cause trouvée »", () => {
  it("retrouve la cause enregistrée pour un indicateur", () => {
    const actions = [
      { id: "a1", definition_id: "k1", title: "Relancer les partenaires", status: "a_faire" },
      { id: "a2", definition_id: "k1", title: `${CAUSE_PREFIX}horaires de publication changés`, status: "fait" },
      { id: "a3", definition_id: "k2", title: `${CAUSE_PREFIX}autre`, status: "fait" },
    ];
    expect(causeOf(actions, "k1")).toMatchObject({ id: "a2", text: "horaires de publication changés" });
    expect(causeOf(actions, "k3")).toBeNull();
  });
});

describe("écran Performance : une seule liste", () => {
  const page = readFileSync(join(process.cwd(), "app", "dashboard", "kpi", "page.tsx"), "utf8");
  const tab = readFileSync(join(process.cwd(), "components", "PerformanceTab.tsx"), "utf8");
  it("plus de tableau d'indicateurs du plan séparé ; les rapports mensuels restent consultables en repli", () => {
    expect(page).not.toContain("<KpiPlanTable");
    expect(page).toMatch(/<details[\s\S]*<KpiTab/);
  });
  it("chaque indicateur montre son évolution et propose la case cause trouvée sous le seuil", () => {
    expect(tab).toContain("trendText(");
    expect(tab).toContain("Cause trouvée");
    expect(tab).toMatch(/state === "alerte"/);
  });
});
