import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ROUTE_CHECKS, runRouteChecks } from "../scripts/routes-check.mjs";

type Check = { path: string; method?: string; expect: number; location?: string };

/** Faux serveur : répond selon une table, et vérifie qu'aucune requête n'en chevauche une autre. */
function fakeServer(overrides: Record<string, number> = {}) {
  let inFlight = 0;
  let maxInFlight = 0;
  const seen: { url: string; cookie: string | null; redirect: string | undefined }[] = [];
  const fetchImpl = async (url: string, init: RequestInit = {}) => {
    inFlight++;
    maxInFlight = Math.max(maxInFlight, inFlight);
    seen.push({ url, cookie: new Headers(init.headers).get("cookie"), redirect: init.redirect });
    await new Promise((r) => setTimeout(r, 2));
    const path = new URL(url).pathname;
    const c = (ROUTE_CHECKS as Check[]).find((x) => x.path === path);
    const status = overrides[path] ?? c?.expect ?? 404;
    inFlight--;
    return new Response(null, { status, headers: status === 307 ? { location: c?.location ?? "/login" } : {} });
  };
  return { fetchImpl, seen, max: () => maxInFlight };
}

describe("contrôle des adresses du site", () => {
  it("couvre les pages publiques, la zone privée, les API privées et une adresse inconnue", () => {
    const byPath = Object.fromEntries((ROUTE_CHECKS as Check[]).map((c) => [c.path, c.expect]));
    for (const p of ["/", "/tarifs", "/login", "/signup", "/mentions-legales", "/cgu", "/confidentialite", "/robots.txt", "/sitemap.xml"]) expect(byPath[p], p).toBe(200);
    expect(byPath["/dashboard"]).toBe(307);
    expect(byPath["/api/account/export"]).toBe(401);
    expect(Object.entries(byPath).some(([p, s]) => /inconnue/.test(p) && s === 404)).toBe(true);
  });

  it("tout répond comme prévu : succès, une ligne par adresse, une requête à la fois, sans cookie, sans suivre les redirections", async () => {
    const srv = fakeServer();
    const lines: string[] = [];
    const r = await runRouteChecks("http://localhost:3000", srv.fetchImpl, (l: string) => lines.push(l));
    expect(r).toEqual({ ok: true, failed: null });
    expect(lines.length).toBeGreaterThanOrEqual((ROUTE_CHECKS as Check[]).length);
    expect(lines.join("\n")).toContain("/tarifs");
    expect(srv.max()).toBe(1);
    expect(srv.seen.every((s) => s.cookie === null && s.redirect === "manual")).toBe(true);
  });

  it("une page publique en 404 : échec qui nomme l'adresse, arrêt au premier écart", async () => {
    const srv = fakeServer({ "/tarifs": 404 });
    const lines: string[] = [];
    const r = await runRouteChecks("http://localhost:3000", srv.fetchImpl, (l: string) => lines.push(l));
    expect(r.ok).toBe(false);
    expect(r.failed).toContain("/tarifs");
    expect(lines.join("\n")).toMatch(/\/tarifs.*404/);
    const idx = (ROUTE_CHECKS as Check[]).findIndex((c) => c.path === "/tarifs");
    expect(srv.seen.length).toBe(idx + 1);
  });

  it("zone privée qui ne renvoie pas vers la connexion : échec", async () => {
    const srv = fakeServer({ "/dashboard": 200 });
    const r = await runRouteChecks("http://localhost:3000", srv.fetchImpl, () => undefined);
    expect(r.failed).toContain("/dashboard");
  });

  it("aucun secret : le script ne lit ni .env ni variable de clé ; la commande et le guide existent", () => {
    const root = process.cwd();
    const src = readFileSync(join(root, "scripts/routes-check.mjs"), "utf8") + readFileSync(join(root, "scripts/launch-check.mjs"), "utf8");
    expect(src).not.toMatch(/\.env|KEY|TOKEN|SECRET/);
    const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
    expect(pkg.scripts["check:launch"]).toBe("node scripts/launch-check.mjs");
    expect(pkg.scripts["check:ready"]).toBeDefined();
    expect(readFileSync(join(root, "docs/EXPLOITATION.md"), "utf8")).toContain("npm run check:launch -- https://markodience.vercel.app");
  });

  it("redirection mal formée : écart signalé, sans plantage", async () => {
    const fetchImpl = async (url: string) => {
      const path = new URL(url).pathname;
      if (path === "/dashboard") return new Response(null, { status: 307, headers: { location: "http://[mal-forme" } });
      const c = (ROUTE_CHECKS as Check[]).find((x) => x.path === path);
      return new Response(null, { status: c?.expect ?? 404, headers: c?.expect === 307 ? { location: "/login" } : {} });
    };
    const r = await runRouteChecks("http://localhost:3000", fetchImpl, () => undefined);
    expect(r.ok).toBe(false);
    expect(r.failed).toContain("/dashboard");
  });
});
