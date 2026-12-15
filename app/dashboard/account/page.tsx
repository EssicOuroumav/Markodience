import type { Metadata } from "next";
import { UserCog } from "lucide-react";
import AccountSettings from "@/components/AccountSettings";
import AgencyBranding from "@/components/AgencyBranding";
import ReminderSettings from "@/components/ReminderSettings";
import { DEFAULT_PREFS, type ReminderPrefs } from "@/lib/reminders";
import PageHeader from "@/components/PageHeader";
import TeamPanel from "@/components/TeamPanel";
import { accountView, ownerTeamNote, seatsUsage } from "@/lib/team";
import { getDashboardContext } from "@/lib/brand";
import { hasFeature } from "@/lib/plans";
import { cleanAgencyName } from "@/lib/whiteLabel";

export const metadata: Metadata = { title: "Mon compte" };

export default async function AccountPage() {
  const { supabase, user, owner, plan, seats, team, subPlan } = await getDashboardContext();
  const view = accountView({ owner, team, plan, subPlan });
  const teamNote = ownerTeamNote({ owner, team, subPlan });
  const isOwnerAgence = view.showTeamPanel;
  const { data: members } = isOwnerAgence ? await supabase.rpc("team_overview") : { data: null };
  const list = (members as { member_id: string; email: string; covered: boolean }[] | null) ?? [];
  const usage = seatsUsage(seats, list.length);
  const { data: prefs } = await supabase.from("reminder_prefs").select("email_enabled, kpi, posts, billing").eq("user_id", user.id).maybeSingle();
  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <PageHeader icon={UserCog} title="Mon compte" description="Vos informations personnelles, votre mot de passe et la maîtrise de vos données." />
      {team && <p className="card-flat !p-5 text-[15px]">Vous faites partie de l&apos;équipe de <strong>{team.ownerEmail}</strong> : vous travaillez sur ses marques. L&apos;abonnement et les paiements sont gérés par cette personne.</p>}
      {teamNote && <p className="card-flat !p-5 text-[15px]">{teamNote}</p>}
      {isOwnerAgence && <TeamPanel label={usage.label} full={usage.full} members={list} />}
      {hasFeature(plan, "white_label") && !team && <AgencyBranding initial={cleanAgencyName(user.user_metadata?.agency_name)} />}
      <ReminderSettings userId={user.id} initial={(prefs as ReminderPrefs | null) ?? DEFAULT_PREFS} />
      <AccountSettings email={user.email ?? ""} fullName={(user.user_metadata?.full_name as string | undefined) ?? ""} phone={(user.user_metadata?.phone as string | undefined) ?? ""} canDelete={view.canDelete} canLeave={view.canLeave} />
    </div>
  );
}
