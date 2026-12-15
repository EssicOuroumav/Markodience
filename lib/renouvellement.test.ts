import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { addUser, supabaseDb } from "../tests/pgSupabase";
import { renewalRequest, renewalText, showRenewalBanner, subscriptionNotice } from "./subscription";

const rpc = vi.fn(async () => ({ data: { claimed: true }, error: null }));
vi.mock("@sentry/nextjs", () => ({ withScope: () => undefined, captureException: () => undefined, captureMessage: () => undefined }));
vi.mock("./payments/admin", () => ({
  createAdminClient: () => {
    const chain = { select: () => chain, update: () => chain, eq: () => chain, maybeSingle: async () => ({ data: { id: "p1", user_id: "u", plan: "pro", seats: 1, amount: 12000, provider: "paydunya", provider_token: "tok", status: "pending" } }) };
    return { from: () => chain, rpc };
  },
}));
vi.mock("./payments/index", () => ({ getProvider: () => ({ provider: { verify: async () => ({ status: "cancelled", amount: 12000, ref: "p1" }) } }) }));

const NOW = new Date("2027-03-10T09:00:00Z");

describe("rappel de fin d'abonnement", () => {
  it("bandeau à 7 jours ou moins, jamais à 8 jours ni en Gratuit", () => {
    expect(subscriptionNotice("pro", "2027-03-17", false, NOW)).toEqual({ kind: "expiring", days: 7 });
    expect(subscriptionNotice("pro", "2027-03-13", false, NOW)).toEqual({ kind: "expiring", days: 3 });
    expect(subscriptionNotice("pro", "2027-03-18", false, NOW)).toBeNull();
    expect(subscriptionNotice("gratuit", null, false, NOW)).toBeNull();
  });
  it("textes : date en clair, et « a pris fin le » après l'échéance", () => {
    expect(renewalText({ kind: "expiring", days: 3 }, "2027-03-13", "Pro")).toContain("13 mars 2027");
    expect(renewalText({ kind: "expired", daysAgo: 2 }, "2027-03-08", "Pro")).toMatch(/^Votre abonnement a pris fin le 8 mars 2027/);
  });
  it("Renouveler relance le même palier et le même nombre de licences ; rien pour un compte jamais payant", () => {
    expect(renewalRequest("agence", 4)).toEqual({ plan: "agence", seats: 4 });
    expect(renewalRequest("pro", 1)).toEqual({ plan: "pro", seats: 1 });
    expect(renewalRequest("gratuit", 1)).toBeNull();
    expect(renewalRequest(null, 1)).toBeNull();
  });
  it("membre d'équipe : pas de bandeau (son accès vient du titulaire) ; titulaire : bandeau", () => {
    expect(showRenewalBanner({ team: { ownerEmail: "a@b.c" } })).toBe(false);
    expect(showRenewalBanner({ team: null })).toBe(true);
    expect(readFileSync(join(process.cwd(), "app/dashboard/layout.tsx"), "utf8")).toContain("showRenewalBanner({ team })");
  });
  it("paiement annulé chez le prestataire : la confirmation refuse et n'active rien", async () => {
    const { confirmPayment } = await import("./payments/confirm");
    expect(await confirmPayment({ token: "tok" })).toEqual({ ok: false, reason: "cancelled" });
    expect(rpc).not.toHaveBeenCalled();
  });
  it("le bouton lance le paiement directement (montant recalculé par le serveur)", () => {
    const src = readFileSync(join(process.cwd(), "components/SubscriptionBanner.tsx"), "utf8");
    expect(src).toContain("RenewButton");
    const btn = readFileSync(join(process.cwd(), "components/RenewButton.tsx"), "utf8");
    expect(btn).toContain('fetch("/api/checkout"');
    expect(btn).not.toMatch(/amount/);
  });
});

describe("activation du paiement de renouvellement (base)", () => {
  let db: PGlite;
  const U = "00000000-0000-4000-8000-0000000000e1";
  beforeAll(async () => {
    db = await supabaseDb();
    await addUser(db, U);
    await db.query("update subscriptions set plan = 'pro', status = 'active', seats = 1, current_period_end = current_date + 3 where user_id = $1", [U]);
  }, 60000);
  const end = async () => (await db.query<{ e: string }>("select current_period_end::text as e from subscriptions where user_id = $1", [U])).rows[0].e;
  const expected = async (sql: string) => (await db.query<{ e: string }>(`select (${sql})::date::text as e`)).rows[0].e;

  it("paiement annulé (jamais activé) : la date de fin ne change pas", async () => {
    const before = await end();
    await db.query("insert into payments (user_id, plan, seats, amount, provider, status) values ($1, 'pro', 1, 12000, 'paydunya', 'cancelled')", [U]);
    expect(await end()).toBe(before);
    expect(before).toBe(await expected("current_date + 3"));
  });
  it("payé 3 jours avant la fin : nouvelle fin = ancienne fin + 1 mois", async () => {
    const p = await db.query<{ id: string }>("insert into payments (user_id, plan, seats, amount, provider) values ($1, 'pro', 1, 12000, 'paydunya') returning id", [U]);
    await db.query("select public.activate_payment($1)", [p.rows[0].id]);
    expect(await end()).toBe(await expected("current_date + 3 + interval '1 month'"));
  });
});
