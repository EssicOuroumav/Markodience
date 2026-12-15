import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { rateLimit, tooMany } from "@/lib/rateLimit";
import { rejectCrossOrigin } from "@/lib/sameOrigin";
import { appUrl } from "@/lib/payments";
import { inviteErrorMessage, newInviteToken } from "@/lib/team";

/** Le titulaire Agence crée un lien d'invitation (valable 7 jours, à usage unique). */
export async function POST(request: Request) {
  const crossOrigin = rejectCrossOrigin(request);
  if (crossOrigin) return crossOrigin;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ ok: false, error: "Connexion requise" }, { status: 401 });
  if (!(await rateLimit(`team-invite:${user.id}`, 20, 3600))) return tooMany();
  const { token, hash } = newInviteToken();
  const { data, error } = await supabase.rpc("create_team_invite", { p_token_hash: hash });
  if (error) return NextResponse.json({ ok: false, error: inviteErrorMessage(error.message) }, { status: 400 });
  return NextResponse.json({ ok: true, link: `${appUrl(request)}/invitation/${token}`, expiresAt: data });
}
