import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { rateLimit, tooMany } from "@/lib/rateLimit";
import { rejectCrossOrigin } from "@/lib/sameOrigin";
import { z } from "zod";

const body = z.object({ member_id: z.string().uuid() });

/** Le titulaire retire un membre (sans effet si l'appelant n'est pas son titulaire). */
export async function POST(request: Request) {
  const crossOrigin = rejectCrossOrigin(request);
  if (crossOrigin) return crossOrigin;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ ok: false, error: "Connexion requise" }, { status: 401 });
  if (!(await rateLimit(`team-remove:${user.id}`, 30, 600))) return tooMany();
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, error: "Requête invalide" }, { status: 400 });
  const { error } = await supabase.rpc("remove_team_member", { p_member: parsed.data.member_id });
  if (error) return NextResponse.json({ ok: false, error: "Le retrait a échoué. Réessayez." }, { status: 400 });
  return NextResponse.json({ ok: true });
}
