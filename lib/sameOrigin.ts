import { NextResponse } from "next/server";

function refuse(): NextResponse {
  return NextResponse.json({ error: "forbidden" }, { status: 403, headers: { "Cache-Control": "no-store" } });
}

function originOf(value: string | undefined | null): string | null {
  if (!value) return null;
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}

/**
 * Refuse (403) une requête qui vient d'un autre site. Renvoie null si elle peut continuer.
 * - En-tête Origin présent : il doit être celui du site (adresse de la requête ou NEXT_PUBLIC_APP_URL).
 * - Sans Origin : Sec-Fetch-Site « cross-site » ou « same-site » est refusé ; sans aucun des deux
 *   (appel direct, outil en ligne de commande), la requête passe comme avant : elle ne porte pas de cookie de navigateur d'un autre site.
 */
export function rejectCrossOrigin(request: Request): NextResponse | null {
  const origin = request.headers.get("origin");
  if (origin !== null) {
    const claimed = originOf(origin);
    if (!claimed) return refuse();
    const allowed = new Set([originOf(request.url), originOf(process.env.NEXT_PUBLIC_APP_URL?.trim())]);
    return allowed.has(claimed) ? null : refuse();
  }
  const site = request.headers.get("sec-fetch-site");
  if (site === "cross-site" || site === "same-site") return refuse();
  return null;
}
