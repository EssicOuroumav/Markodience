// Contrôle des adresses du site : chaque adresse est appelée sans cookie, une à la fois,
// sans suivre les redirections, et doit répondre le code attendu. Aucune clé n'est utilisée.

/** Adresses et codes attendus. Une adresse ajoutée au site se déclare ici. */
export const ROUTE_CHECKS = [
  { path: "/", expect: 200 },
  { path: "/tarifs", expect: 200 },
  { path: "/login", expect: 200 },
  { path: "/signup", expect: 200 },
  { path: "/forgot-password", expect: 200 },
  { path: "/mentions-legales", expect: 200 },
  { path: "/cgu", expect: 200 },
  { path: "/confidentialite", expect: 200 },
  { path: "/robots.txt", expect: 200 },
  { path: "/sitemap.xml", expect: 200 },
  { path: "/dashboard", expect: 307, location: "/login" },
  { path: "/dashboard/account", expect: 307, location: "/login" },
  { path: "/admin", expect: 307, location: "/login" },
  { path: "/api/account/export", expect: 401 },
  { path: "/api/team/invite", method: "POST", expect: 401 },
  { path: "/api/generate", method: "POST", expect: 401 },
  { path: "/adresse-inconnue-markodience", expect: 404 },
];

/**
 * Lance les contrôles dans l'ordre et s'arrête au premier écart.
 * @param {string} base
 * @param {(url: string, init?: RequestInit) => Promise<Response>} [fetchImpl]
 * @param {(line: string) => void} [log]
 * @returns {Promise<{ ok: boolean, failed: string | null }>}
 */
export async function runRouteChecks(base, fetchImpl = fetch, log = console.log) {
  const root = base.replace(/\/$/, "");
  for (const c of ROUTE_CHECKS) {
    const label = `${c.method ?? "GET"} ${c.path}`;
    let res = null;
    try {
      res = await fetchImpl(root + c.path, {
        method: c.method ?? "GET",
        redirect: "manual",
        headers: c.method === "POST" ? { "Content-Type": "application/json" } : {},
        body: c.method === "POST" ? "{}" : undefined,
      });
    } catch {
      res = null;
    }
    const status = res ? res.status : "erreur réseau";
    const location = res?.headers?.get?.("location") ?? "";
    const goodStatus = res && res.status === c.expect;
    let goodLocation = !c.location;
    if (c.location) {
      try { goodLocation = new URL(location || "/", root).pathname === c.location; } catch { goodLocation = false; }
    }
    if (goodStatus && goodLocation) {
      log(`  ✓ ${label} : ${status}`);
      continue;
    }
    const why = goodStatus ? `redirige vers ${location || "rien"} au lieu de ${c.location}` : `${status} au lieu de ${c.expect}`;
    log(`  ✗ ${label} : ${why}`);
    return { ok: false, failed: `${label} : ${why}` };
  }
  return { ok: true, failed: null };
}
