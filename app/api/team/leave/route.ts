import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { rateLimit, tooMany } from "@/lib/rateLimit";
import { rejectCrossOrigin } from "@/lib/sameOrigin";

/** Le membre quitte l'équipe du titulaire. */
export async function POST(request: Request) {
  const crossOrigin = rejectCrossOrigin(request);
  if (crossOrigin) return crossOrigin;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ ok: false, error: "Connexion requise" }, { status: 401 });
  if (!(await rateLimit(`team-leave:${user.id}`, 10, 600))) return tooMany();
  const { error } = await supabase.rpc("leave_team");
  if (error) return NextResponse.json({ ok: false, error: "Impossible de quitter l'équipe. Réessayez." }, { status: 400 });
  return NextResponse.json({ ok: true });
}
