import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isAdmin } from "@/lib/admin";
import { isPlanId, type PlanId } from "@/lib/plans";
import type { BrandProfile } from "@/types";

export const ACTIVE_BRAND_COOKIE = "active_brand";

/** Utilisateur connecté + profils + profil actif (cookie, sinon le premier). */
/** Mis en cache pour la durée d'une requête : le layout et la page partagent le même résultat. */
export const getDashboardContext = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profiles } = await supabase
    .from("brand_profiles")
    .select("*")
    .order("created_at", { ascending: true })
    .returns<BrandProfile[]>();
  if (!profiles || profiles.length === 0) redirect("/signup");

  const { data: sub } = await supabase.rpc("my_subscription").maybeSingle<{ plan: string; seats: number; current_period_end: string | null }>();
  const owner = isAdmin(user);
  const plan: PlanId = owner ? "agence" : isPlanId(sub?.plan) ? sub.plan : "gratuit";

  // Dernier palier payé (même échu) : le bouton Renouveler relance le même paiement.
  const { data: rawSub } = await supabase.from("subscriptions").select("plan").eq("user_id", user.id).maybeSingle<{ plan: string | null }>();

  // Membre d'une équipe Agence : il travaille sur les marques du titulaire (règles d'accès en base).
  const { data: teamRow } = await supabase.rpc("my_team").maybeSingle<{ owner_id: string; owner_email: string }>();
  const team = teamRow ? { ownerId: teamRow.owner_id, ownerEmail: teamRow.owner_email } : null;

  const wanted = (await cookies()).get(ACTIVE_BRAND_COOKIE)?.value;
  const active = profiles.find((p) => p.id === wanted) ?? profiles[0];
  return { supabase, user, owner, profiles, active, plan, seats: sub?.seats ?? 1, periodEnd: sub?.current_period_end ?? null, team, lastPlan: rawSub?.plan ?? null, subPlan: sub?.plan ?? null };
});
