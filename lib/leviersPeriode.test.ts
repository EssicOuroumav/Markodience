import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import LeverStatus from "../components/LeverStatus";
import { changeFrequency, doneCount, doneLabel, isLate, isLeverDone, toggleLever } from "./organicLever";
import { moveLever, removeLever } from "./strategyEdit";

const base = { title: "T", why: "", action: "A", network: "", due: "", kpi: "" };
const weekly = { ...base, frequency: "weekly" as const };

describe("actions répétées, une case par période", () => {
  it("chaque semaine : cochée un lundi, faite jusqu'au dimanche, à faire le lundi suivant", () => {
    const { levers } = toggleLever([weekly], [], 0, "2027-01-04"); // lundi
    expect(levers[0].last_done).toBe("2027-01-04");
    expect(isLeverDone(levers[0], 0, [], "2027-01-10")).toBe(true); // dimanche
    expect(isLeverDone(levers[0], 0, [], "2027-01-11")).toBe(false); // lundi suivant
  });

  it("chaque jour : même date seulement ; chaque mois : même mois seulement", () => {
    const d = toggleLever([{ ...base, frequency: "daily" as const }], [], 0, "2027-01-05").levers[0];
    expect(isLeverDone(d, 0, [], "2027-01-05")).toBe(true);
    expect(isLeverDone(d, 0, [], "2027-01-06")).toBe(false);
    const m = toggleLever([{ ...base, frequency: "monthly" as const }], [], 0, "2027-01-31").levers[0];
    expect(isLeverDone(m, 0, [], "2027-01-02")).toBe(true);
    expect(isLeverDone(m, 0, [], "2027-02-01")).toBe(false);
  });

  it("avant que la date du jour soit lue, aucune erreur et rien de compté", () => {
    expect(isLeverDone({ ...weekly, last_done: "2027-01-04" }, 0, [], "")).toBe(false);
  });

  it("décocher pendant la période remet l'action à faire", () => {
    const once = toggleLever([weekly], [], 0, "2027-01-04");
    const back = toggleLever(once.levers, once.done, 0, "2027-01-06");
    expect(isLeverDone(back.levers[0], 0, back.done, "2027-01-06")).toBe(false);
  });

  it("libellés et compteur", () => {
    expect(doneLabel("once")).toBe("Action faite");
    expect(doneLabel("daily")).toBe("Fait aujourd'hui");
    expect(doneLabel("weekly")).toBe("Fait cette semaine");
    expect(doneLabel("monthly")).toBe("Fait ce mois-ci");
    const levers = [{ ...base, frequency: "once" as const }, { ...weekly, last_done: "2027-01-04" }, { ...weekly, last_done: "2026-12-28" }];
    expect(doneCount(levers, [0], "2027-01-06")).toBe(2);
  });
});

describe("actions ponctuelles", () => {
  it("se cochent comme avant (cases organic_done), et suivent leurs leviers", () => {
    const one = { ...base, frequency: "once" as const };
    const r = toggleLever([one, one], [], 1, "2027-01-04");
    expect(r.done).toEqual([1]);
    expect(r.levers[1].last_done).toBeUndefined();
    expect(moveLever(r.levers, r.done, 1, -1).done).toEqual([0]);
    expect(removeLever(r.levers, r.done, 0).done).toEqual([0]);
  });

  it("en retard : échéance passée et non faite seulement", () => {
    const late = { ...base, frequency: "once" as const, due: "2027-01-03" };
    expect(isLate(late, 0, [], "2027-01-04")).toBe(true);
    expect(isLate(late, 0, [0], "2027-01-04")).toBe(false);
    expect(isLate({ ...late, due: "2027-01-04" }, 0, [], "2027-01-04")).toBe(false);
    expect(isLate({ ...late, due: "" }, 0, [], "2027-01-04")).toBe(false);
  });

  it("changer la fréquence oublie l'ancienne case et la date faite", () => {
    const one = { ...base, frequency: "once" as const, due: "2027-01-10" };
    const r = changeFrequency([one], [0], 0, "weekly");
    expect(r.done).toEqual([]);
    expect(r.levers[0]).toMatchObject({ frequency: "weekly", due: "" });
    const back = changeFrequency([{ ...weekly, last_done: "2027-01-04" }], [], 0, "once");
    expect(back.levers[0].last_done).toBeUndefined();
  });

  it("affichage : libellé selon la fréquence, pastille seulement en retard", () => {
    const html = (ok: boolean, late: boolean, frequency: "once" | "weekly") => renderToStaticMarkup(createElement(LeverStatus, { ok, late, frequency }));
    expect(html(true, false, "weekly")).toContain("Fait cette semaine");
    expect(html(true, false, "weekly")).toContain('aria-pressed="true"');
    expect(html(false, true, "once")).toContain("En retard");
    expect(html(false, false, "once")).not.toContain("En retard");
  });

  it("l'écran utilise ces règles", () => {
    const src = readFileSync(join(process.cwd(), "components/OrganicTab.tsx"), "utf8");
    expect(src).toMatch(/toggleLever\(/);
    expect(src).toMatch(/<LeverStatus ok=\{ok\} late=\{late\}/);
    expect(src).toMatch(/setToday\(todayIso\(\)\)/);
    expect(src).toMatch(/doneCount\(/);
  });
});
