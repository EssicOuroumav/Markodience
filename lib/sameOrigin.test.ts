import { afterEach, describe, expect, it } from "vitest";
import { rejectCrossOrigin } from "./sameOrigin";

const URL_SITE = "https://markodience.exemple/api/generate";

function req(headers: Record<string, string> = {}): Request {
  return new Request(URL_SITE, { method: "POST", headers });
}

afterEach(() => {
  delete process.env.NEXT_PUBLIC_APP_URL;
});

describe("rejectCrossOrigin", () => {
  it("refuse (403) une origine d'un autre site", async () => {
    const res = rejectCrossOrigin(req({ origin: "https://autre.exemple" }));
    expect(res?.status).toBe(403);
    expect(await res?.json()).toEqual({ error: "forbidden" });
  });

  it("laisse passer l'origine du site", () => {
    expect(rejectCrossOrigin(req({ origin: "https://markodience.exemple" }))).toBeNull();
  });

  it("laisse passer l'adresse publique configurée, même si l'adresse de la requête diffère", () => {
    process.env.NEXT_PUBLIC_APP_URL = "https://www.markodience.exemple/";
    expect(rejectCrossOrigin(req({ origin: "https://www.markodience.exemple" }))).toBeNull();
  });

  it("refuse une origine mal formée", () => {
    expect(rejectCrossOrigin(req({ origin: "pas une adresse" }))?.status).toBe(403);
  });

  it("refuse l'origine « null » (page isolée)", () => {
    expect(rejectCrossOrigin(req({ origin: "null" }))?.status).toBe(403);
  });

  it("refuse un faux site dont le nom commence comme le vrai", () => {
    expect(rejectCrossOrigin(req({ origin: "https://markodience.exemple.autre.exemple" }))?.status).toBe(403);
  });

  it("sans Origin : accepte Sec-Fetch-Site same-origin", () => {
    expect(rejectCrossOrigin(req({ "sec-fetch-site": "same-origin" }))).toBeNull();
  });

  it("sans Origin : refuse Sec-Fetch-Site cross-site", () => {
    expect(rejectCrossOrigin(req({ "sec-fetch-site": "cross-site" }))?.status).toBe(403);
  });

  it("sans Origin ni Sec-Fetch-Site (appel direct, outil) : traité comme avant", () => {
    expect(rejectCrossOrigin(req())).toBeNull();
  });

  it("Origin d'un autre site : refusée même si Sec-Fetch-Site dit same-origin", () => {
    expect(rejectCrossOrigin(req({ origin: "https://autre.exemple", "sec-fetch-site": "same-origin" }))?.status).toBe(403);
  });
});
