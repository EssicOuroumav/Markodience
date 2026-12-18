import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import ReportHistoryItem from "../components/ReportHistoryItem";
import { REPORT_OPEN_EVENT, monthAfterDelete, monthOptions, unsentInputs } from "./kpiMonthReport";

const report = { id: "a", month: "2026-11-01", data: {}, submitted_at: "2026-12-18T10:00:00Z", deadline: "2026-12-05" };

describe("ouvrir un rapport envoyé dans « Rapport du mois »", () => {
  it("le nom du mois est un bouton actif « Ouvrir le rapport de … »", () => {
    const html = renderToStaticMarkup(createElement(ReportHistoryItem, { report, busy: false, onPdf: () => {}, onDelete: () => {}, onView: () => {} }));
    expect(html).toContain('aria-label="Ouvrir le rapport de novembre 2026"');
    expect(html).not.toMatch(/<button[^>]*disabled=""[^>]*aria-label="Ouvrir/);
    expect(html).toContain(">PDF<");
    expect(html).toContain('aria-label="Supprimer le rapport de novembre 2026"');
  });

  it("un mois envoyé hors des 12 derniers mois est ajouté à la liste, sans doublon, du plus récent au plus ancien", () => {
    const recent = ["2026-12-01", "2026-11-01"];
    expect(monthOptions(recent, [{ month: "2026-11-01" }, { month: "2025-03-01" }])).toEqual(["2026-12-01", "2026-11-01", "2025-03-01"]);
  });

  it("« Rapports envoyés » envoie l'ouverture, « Rapport du mois » sélectionne le mois et se montre", () => {
    expect(REPORT_OPEN_EVENT).toBe("markodience:kpi-report-open");
    const tab = readFileSync(join(process.cwd(), "components/KpiTab.tsx"), "utf8");
    expect(tab).toMatch(/new CustomEvent\(REPORT_OPEN_EVENT, \{ detail: \{ month: r\.month \} \}\)/);
    const mr = readFileSync(join(process.cwd(), "components/MonthReport.tsx"), "utf8");
    expect(mr).toContain("window.addEventListener(REPORT_OPEN_EVENT");
    expect(mr).toMatch(/pickMonth\(m\)/);
    expect(mr).toContain("scrollIntoView");
    expect(mr).toContain("monthOptions(");
  });

  it("rapport ancien ouvert puis supprimé : retour au mois en cours ; mois récent : il reste sélectionné", () => {
    const recent = ["2026-12-01", "2026-11-01"];
    expect(monthAfterDelete("2025-03-01", "2025-03-01", recent)).toBe("2026-12-01");
    expect(monthAfterDelete("2026-11-01", "2026-11-01", recent)).toBe("2026-11-01");
    expect(monthAfterDelete("2026-12-01", "2025-03-01", recent)).toBe("2026-12-01");
  });

  it("chiffres saisis non envoyés : on prévient avant d'ouvrir un autre mois", () => {
    expect(unsentInputs({ d1: "120" }, "2026-12-01", "2026-11-01")).toBe(true);
    expect(unsentInputs({ d1: " " }, "2026-12-01", "2026-11-01")).toBe(false);
    expect(unsentInputs({ d1: "120" }, "2026-11-01", "2026-11-01")).toBe(false);
  });
});
