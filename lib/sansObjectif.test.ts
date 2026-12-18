import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { KPI_STATE_LABEL, STATE_CLS, kpiState, stateCounts } from "./performance";

const def = (o: Partial<{ baseline: number | null; target: number | null; alert_threshold: number | null }>) => ({ direction: "hausse" as const, baseline: null, target: null, alert_threshold: null, ...o });

describe("indicateur sans objectif", () => {
  it("valeur 0, sans objectif ni seuil : « Sans objectif », en gris", () => {
    expect(kpiState(def({}), 0)).toBe("sans_objectif");
    expect(kpiState(def({ baseline: 145 }), 300)).toBe("sans_objectif");
    expect(KPI_STATE_LABEL.sans_objectif).toBe("Sans objectif");
    expect(STATE_CLS.sans_objectif).toBe(STATE_CLS.sans_donnee);
  });

  it("seuil franchi : alerte inchangée ; avec objectif : états inchangés", () => {
    expect(kpiState(def({ alert_threshold: 1 }), 0)).toBe("alerte");
    expect(kpiState(def({ alert_threshold: 1 }), 3)).toBe("sans_objectif"); // seuil sans objectif, au-dessus du seuil
    expect(kpiState(def({ target: 10 }), 12)).toBe("atteint");
    expect(kpiState(def({ baseline: 0, target: 10 }), 6)).toBe("en_bonne_voie");
    expect(kpiState(def({ baseline: 0, target: 10 }), 2)).toBe("en_retard");
  });

  it("le résumé compte à part les indicateurs sans objectif", () => {
    expect(stateCounts(["sans_objectif", "en_bonne_voie", "atteint", "alerte", "en_retard", "sans_objectif", "sans_donnee"])).toEqual({ ok: 2, retard: 1, alerte: 1, sansObjectif: 2 });
    const src = readFileSync(join(process.cwd(), "components/PerformanceTab.tsx"), "utf8");
    expect(src).toContain("stateCounts(");
    expect(src).toContain("sans objectif");
  });
});
