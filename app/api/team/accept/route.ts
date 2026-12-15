import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { rateLimit, tooMany } from "@/lib/rateLimit";
import { rejectCrossOrigin } from "@/lib/sameOrigin";
import { z } from "zod";
import { hashInviteToken, inviteErrorMessage } from "@/lib/team";

const body = z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{20,100}$/) });

/** La personne invitée, connectée, rejoint l'équipe du titulaire. */
export async function POST(request: Request) {
  const crossOrigin = rejectCrossOrigin(request);
  if (crossOrigin) return crossOrigin;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ ok: false, error: "Connexion requise" }, { status: 401 });
  if (!(await rateLimit(`team-accept:${user.id}`, 10, 600))) return tooMany();
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, error: "Invitation invalide ou expirée" }, { status: 400 });
  const { error } = await supabase.rpc("accept_team_invite", { p_token_hash: hashInviteToken(parsed.data.token) });
  if (error) return NextResponse.json({ ok: false, error: inviteErrorMessage(error.message) }, { status: 400 });
  return NextResponse.json({ ok: true });
}
