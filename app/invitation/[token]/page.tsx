import type { Metadata } from "next";
import Link from "next/link";
import AuthShell from "@/components/AuthShell";
import AcceptInvite from "@/components/AcceptInvite";
import { createClient } from "@/lib/supabase/server";
import { isInviteToken } from "@/lib/team";

export const metadata: Metadata = { title: "Invitation", robots: { index: false } };

/** Lien d'invitation d'équipe : la personne se connecte (ou crée son compte), puis rejoint l'équipe. */
export default async function InvitationPage(props: { params: Promise<{ token: string }> }) {
  const { token } = await props.params;
  const valid = isInviteToken(token);
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return (
    <AuthShell>
      <h1 className="text-[28px]">Invitation à rejoindre une équipe</h1>
      {!valid ? (
        <p role="alert" className="mt-4 text-[15px] text-danger">Invitation invalide ou expirée</p>
      ) : user ? (
        <>
          <p className="mt-4 text-[15px] text-ink-secondary">Vous êtes connecté avec {user.email}. En rejoignant l&apos;équipe, vous verrez et modifierez les marques de la personne qui vous invite.</p>
          <AcceptInvite token={token} />
        </>
      ) : (
        <>
          <p className="mt-4 text-[15px] text-ink-secondary">Connectez-vous pour accepter. Vous n&apos;avez pas de compte ? Créez-le, confirmez votre e-mail, puis rouvrez ce lien.</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href={`/login?next=${encodeURIComponent(`/invitation/${token}`)}`} className="btn-primary">Se connecter</Link>
            <Link href="/signup" className="btn-secondary">Créer un compte</Link>
          </div>
        </>
      )}
    </AuthShell>
  );
}
