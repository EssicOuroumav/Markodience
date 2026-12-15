import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { addUser, asUser, supabaseDb } from "../tests/pgSupabase";
import { accountView, hashInviteToken, inviteErrorMessage, isInviteToken, newInviteToken, seatsUsage } from "./team";

const OWNER = "00000000-0000-4000-8000-00000000000a";
const MEMBER = "00000000-0000-4000-8000-00000000000b";
const OTHER = "00000000-0000-4000-8000-00000000000c";
const THIRD = "00000000-0000-4000-8000-00000000000d";
const BRAND = "00000000-0000-4000-8000-0000000000f1";

let db: PGlite;
const sql = <T = Record<string, unknown>>(s: string, p: unknown[] = []) => db.query<T>(s, p);
const fails = async (p: Promise<unknown>) => { try { await p; return null; } catch (e) { return (e as Error).message; } };

async function invite(uid = OWNER) {
  const { token, hash } = newInviteToken();
  await asUser(db, uid, "select public.create_team_invite($1)", [hash]);
  return token;
}
const accept = (uid: string, token: string) => asUser(db, uid, "select public.accept_team_invite($1) as owner", [hashInviteToken(token)]);
const brandsOf = async (uid: string) => (await asUser<{ id: string }>(db, uid, "select id from brand_profiles where id = $1", [BRAND])).length;

beforeAll(async () => {
  db = await supabaseDb();
  for (const u of [OWNER, MEMBER, OTHER, THIRD]) await addUser(db, u);
  await sql("update subscriptions set plan = 'agence', status = 'active', seats = 2, current_period_end = current_date + 20 where user_id = $1", [OWNER]);
  await sql("insert into brand_profiles (id, user_id, name) values ($1, $2, 'Marque du titulaire')", [BRAND, OWNER]);
  await sql("insert into payments (user_id, plan, seats, amount, provider, status) values ($1, 'agence', 2, 36000, 'paydunya', 'completed')", [OWNER]);
}, 60000);

describe("licences Agence : invitation (règles d'accès dans la base)", () => {
  it("2 licences, 0 membre : l'invitation est créée ; un lien inconnu, expiré ou déjà utilisé est refusé", async () => {
    expect(await fails(accept(MEMBER, "inconnu"))).toMatch(/INVITATION_INVALIDE/);
    const old = newInviteToken();
    await sql("insert into team_invites (owner_id, token_hash, expires_at) values ($1, $2, now() - interval '1 day')", [OWNER, old.hash]);
    expect(await fails(accept(MEMBER, old.token))).toMatch(/INVITATION_INVALIDE/);
    const token = await invite();
    expect((await accept(MEMBER, token))[0]).toMatchObject({ owner: OWNER });
    expect(await fails(accept(OTHER, token))).toMatch(/INVITATION_INVALIDE/);
  });

  it("le membre voit et modifie les marques du titulaire", async () => {
    expect(await brandsOf(MEMBER)).toBe(1);
    await asUser(db, MEMBER, "insert into content_pillars (brand_profile_id, name) values ($1, 'Pilier du membre')", [BRAND]);
    await asUser(db, MEMBER, "insert into posts (brand_profile_id, scheduled_date, status) values ($1, current_date, 'brouillon')", [BRAND]);
    expect((await asUser(db, OWNER, "select 1 from content_pillars where brand_profile_id = $1", [BRAND])).length).toBe(1);
    expect((await asUser<{ plan: string }>(db, MEMBER, "select public.my_plan() as plan"))[0].plan).toBe("agence");
  });

  it("2 licences et 1 membre : nouvelle invitation refusée (toutes les licences utilisées)", async () => {
    expect(await fails(invite())).toMatch(/LICENCES_PLEINES/);
  });

  it("le membre ne crée ni ne supprime de marque, n'invite personne et ne lit pas les paiements du titulaire", async () => {
    expect(await fails(asUser(db, MEMBER, "insert into brand_profiles (user_id, name) values ($1, 'x')", [MEMBER]))).not.toBeNull();
    expect(await fails(asUser(db, MEMBER, "insert into brand_profiles (user_id, name) values ($1, 'x')", [OWNER]))).not.toBeNull();
    await asUser(db, MEMBER, "delete from brand_profiles where id = $1", [BRAND]);
    expect(await brandsOf(OWNER)).toBe(1);
    await asUser(db, MEMBER, "update brand_profiles set user_id = $2 where id = $1", [BRAND, MEMBER]).catch(() => null);
    expect((await sql("select user_id from brand_profiles where id = $1", [BRAND])).rows[0]).toMatchObject({ user_id: OWNER });
    expect(await fails(invite(MEMBER))).toMatch(/AGENCE_REQUISE/);
    expect((await asUser(db, MEMBER, "select 1 from payments")).length).toBe(0);
    expect((await asUser(db, MEMBER, "select 1 from subscriptions where user_id = $1", [OWNER])).length).toBe(0);
  });

  it("un utilisateur sans invitation ne voit rien du titulaire", async () => {
    expect(await brandsOf(OTHER)).toBe(0);
    expect((await asUser(db, OTHER, "select 1 from content_pillars where brand_profile_id = $1", [BRAND])).length).toBe(0);
    expect(await fails(asUser(db, OTHER, "insert into content_pillars (brand_profile_id, name) values ($1, 'intrus')", [BRAND]))).not.toBeNull();
  });

  it("le titulaire voit ses membres ; un étranger ne voit pas l'équipe", async () => {
    const team = await asUser<{ member_id: string; covered: boolean }>(db, OWNER, "select * from public.team_overview()");
    expect(team).toEqual([expect.objectContaining({ member_id: MEMBER, covered: true })]);
    expect(await asUser(db, OTHER, "select * from public.team_overview()")).toEqual([]);
    expect((await asUser(db, OTHER, "select 1 from team_members")).length).toBe(0);
  });

  it("abonnement échu ou passé en Pro : le membre perd l'accès ; renouvelé : il le retrouve", async () => {
    await sql("update subscriptions set current_period_end = current_date - 1 where user_id = $1", [OWNER]);
    expect(await brandsOf(MEMBER)).toBe(0);
    await sql("update subscriptions set current_period_end = current_date + 20, plan = 'pro' where user_id = $1", [OWNER]);
    expect(await brandsOf(MEMBER)).toBe(0);
    await sql("update subscriptions set plan = 'agence' where user_id = $1", [OWNER]);
    expect(await brandsOf(MEMBER)).toBe(1);
  });

  it("licences réduites : seul le membre le plus ancien reste couvert", async () => {
    await sql("update subscriptions set seats = 3 where user_id = $1", [OWNER]);
    await accept(THIRD, await invite());
    expect(await brandsOf(THIRD)).toBe(1);
    await sql("update subscriptions set seats = 2 where user_id = $1", [OWNER]);
    expect(await brandsOf(MEMBER)).toBe(1);
    expect(await brandsOf(THIRD)).toBe(0);
  });

  it("le titulaire retire un membre : ce membre ne voit plus aucune marque ; un membre ne peut retirer personne", async () => {
    await asUser(db, MEMBER, "select public.remove_team_member($1)", [THIRD]).catch(() => null);
    expect((await sql("select 1 from team_members where member_id = $1", [THIRD])).rows.length).toBe(1);
    await asUser(db, OWNER, "select public.remove_team_member($1)", [MEMBER]);
    expect(await brandsOf(MEMBER)).toBe(0);
  });

  it("l'abonnement du titulaire garde ses licences et sa date de fin", async () => {
    const s = (await sql<{ plan: string; seats: number }>("select plan, seats from subscriptions where user_id = $1", [OWNER])).rows[0];
    expect(s).toMatchObject({ plan: "agence", seats: 2 });
  });
});

describe("licences : affichage et liens", () => {
  it("compteur : le titulaire compte pour une licence", () => {
    expect(seatsUsage(2, 0)).toMatchObject({ label: "2 licences : 1 utilisée", full: false });
    expect(seatsUsage(2, 1)).toMatchObject({ label: "2 licences : 2 utilisées", full: true });
    expect(seatsUsage(5, 1)).toMatchObject({ label: "5 licences : 2 utilisées", full: false });
  });
  it("lien : jeton long et aléatoire, seule son empreinte est gardée", () => {
    const a = newInviteToken(), b = newInviteToken();
    expect(a.token).not.toBe(b.token);
    expect(a.token.length).toBeGreaterThanOrEqual(40);
    expect(a.hash).toBe(hashInviteToken(a.token));
    expect(a.hash).not.toContain(a.token);
  });
  it("messages d'erreur en français", () => {
    expect(inviteErrorMessage("INVITATION_INVALIDE")).toBe("Invitation invalide ou expirée");
    expect(inviteErrorMessage("x LICENCES_PLEINES y")).toBe("Toutes vos licences sont utilisées");
  });
  it("écrans et routes branchés", () => {
    const root = process.cwd();
    for (const f of ["app/api/team/invite/route.ts", "app/api/team/accept/route.ts", "app/api/team/remove/route.ts", "app/invitation/[token]/page.tsx"]) expect(existsSync(join(root, f)), f).toBe(true);
    for (const f of ["app/api/team/invite/route.ts", "app/api/team/accept/route.ts", "app/api/team/remove/route.ts"]) expect(readFileSync(join(root, f), "utf8")).toContain("rejectCrossOrigin");
    const account = readFileSync(join(root, "app/dashboard/account/page.tsx"), "utf8");
    expect(account).toMatch(/TeamPanel/);
    expect(readFileSync(join(root, "lib/brand.ts"), "utf8")).toMatch(/my_team/);
  });
});

describe("membre : ce qui est montré et ce qui est refusé", () => {
  it("le lien est valable 7 jours", async () => {
    await sql("update subscriptions set seats = 5 where user_id = $1", [OWNER]);
    const { hash } = newInviteToken();
    await asUser(db, OWNER, "select public.create_team_invite($1)", [hash]);
    const r = (await sql<{ days: number }>("select round(extract(epoch from expires_at - now()) / 86400) as days from team_invites where token_hash = $1", [hash])).rows[0];
    expect(Number(r.days)).toBe(7);
  });
  it("un membre quitte l'équipe et ne voit plus rien ; un non-membre qui quitte ne change rien", async () => {
    await accept(OTHER, await invite());
    expect(await brandsOf(OTHER)).toBe(1);
    await asUser(db, OTHER, "select public.leave_team()");
    expect(await brandsOf(OTHER)).toBe(0);
    await asUser(db, OWNER, "select public.leave_team()");
    expect(await brandsOf(OWNER)).toBe(1);
  });
  it("membre : ni achat, ni abonnement, ni suppression du compte (il quitte d'abord), ni invitations", () => {
    expect(accountView({ owner: false, team: { ownerEmail: "a@b.c" }, plan: "agence" })).toEqual({ canDelete: false, canLeave: true, showTeamPanel: false, showPricing: false, showSubscription: false });
    expect(accountView({ owner: false, team: null, plan: "agence" })).toEqual({ canDelete: true, canLeave: false, showTeamPanel: true, showPricing: true, showSubscription: true });
    expect(accountView({ owner: false, team: null, plan: "pro" }).showTeamPanel).toBe(false);
  });
  it("Mon compte et Mon palier appliquent ces règles", () => {
    const root = process.cwd();
    const account = readFileSync(join(root, "app/dashboard/account/page.tsx"), "utf8");
    expect(account).toContain("canDelete={view.canDelete}");
    expect(account).toContain("canLeave={view.canLeave}");
    const upgrade = readFileSync(join(root, "app/dashboard/upgrade/page.tsx"), "utf8");
    expect(upgrade).toMatch(/!view\.showPricing[\s\S]{0,400}PricingCards/);
  });
  it("paiement et suppression de compte appelés par un membre : ils n'agissent que sur son propre compte", () => {
    const root = process.cwd();
    const checkout = readFileSync(join(root, "app/api/checkout/route.ts"), "utf8");
    expect(checkout).toContain("user_id: user.id");
    expect(checkout).not.toMatch(/user_id:\s*z\./);
    const del = readFileSync(join(root, "app/api/account/delete/route.ts"), "utf8");
    expect(del).toContain("deleteUser(user.id)");
    expect(del).toContain('.eq("user_id", user.id)');
    expect(del).not.toMatch(/user_id:\s*z\./);
  });
  it("lien mal formé : refusé sans rien ouvrir", () => {
    expect(isInviteToken(newInviteToken().token)).toBe(true);
    for (const t of ["", "court", "../../dashboard", "a".repeat(101), "abc def ghi jkl mno pqr"]) expect(isInviteToken(t), t).toBe(false);
    const page = readFileSync(join(process.cwd(), "app/invitation/[token]/page.tsx"), "utf8");
    expect(page).toMatch(/!valid \?[\s\S]{0,200}Invitation invalide ou expirée/);
  });
});
