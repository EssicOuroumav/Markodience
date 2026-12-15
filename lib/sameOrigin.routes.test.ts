import { describe, expect, it } from "vitest";

/** Les 6 routes à cookie qui modifient des données refusent une requête venue d'un autre site, avant toute lecture de session ou de base. */
const ROUTES = ["generate", "checkout", "account/delete", "admin/action", "validation/create", "validation/revoke"];

describe("contrôle d'origine sur les routes", () => {
  for (const r of ROUTES) {
    it(`/api/${r} répond 403 à une origine étrangère`, async () => {
      const { POST } = await import(`../app/api/${r}/route`);
      const res = await POST(
        new Request(`https://markodience.exemple/api/${r}`, {
          method: "POST",
          headers: { origin: "https://autre.exemple", "content-type": "application/json" },
          body: "{}",
        }),
      );
      expect(res.status).toBe(403);
    });

    it(`/api/${r} refuse Sec-Fetch-Site cross-site sans Origin`, async () => {
      const { POST } = await import(`../app/api/${r}/route`);
      const res = await POST(
        new Request(`https://markodience.exemple/api/${r}`, {
          method: "POST",
          headers: { "sec-fetch-site": "cross-site" },
          body: "{}",
        }),
      );
      expect(res.status).toBe(403);
    });
  }
});
