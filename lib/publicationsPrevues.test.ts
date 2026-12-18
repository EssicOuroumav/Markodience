import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import MonthReport from "../components/MonthReport";
import { EMPTY_KPI } from "./kpi";
import { buildSubmission, plannedSaved } from "./kpiMonthReport";

const month = new Date();
const m = `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, "0")}-01`;
const render = (reports: { id: string; month: string; data: unknown; submitted_at: string | null; deadline: string | null }[]) =>
  renderToStaticMarkup(createElement(MonthReport, { brandId: "b1", defs: [], values: [], reports, deadlineDay: 5, onSaved: () => {}, today: "2026-12-18" }));

describe("« Publications prévues » : déjà enregistré", () => {
  it("valeur enregistrée lue telle quelle, y compris 0", () => {
    expect(plannedSaved({ posts_planned: 0 })).toBe(0);
    expect(plannedSaved({ posts_planned: 12 })).toBe(12);
    expect(plannedSaved(undefined)).toBeNull();
  });

  it("rapport avec 0 publication prévue : mention « Déjà enregistré : 0 »", () => {
    const html = render([{ id: "r", month: m, data: { posts_planned: 0 }, submitted_at: "2026-12-10T10:00:00Z", deadline: "2027-01-05" }]);
    expect(html).toContain("Déjà enregistré : 0. Laissez vide pour le garder.");
  });

  it("pas de rapport : pas de mention", () => {
    expect(render([])).not.toContain("Déjà enregistré");
  });

  it("champ laissé vide : la valeur enregistrée est gardée", () => {
    const r = buildSubmission({ defs: [], inputs: {}, existing: [], postsPlanned: "", best: "", notes: "", previous: { ...EMPTY_KPI, posts_planned: 12 } });
    expect("data" in r && r.data.posts_planned).toBe(12);
  });

  it("après un envoi, le champ est vidé : la valeur s'affiche dans « Déjà enregistré »", async () => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync(new URL("../components/MonthReport.tsx", import.meta.url), "utf8");
    const submit = src.slice(src.indexOf("async function submit()"), src.indexOf("async function saveDay("));
    expect(submit).toMatch(/setInputs\(\{\}\);\s*setPostsPlanned\(""\)/);
  });
});
