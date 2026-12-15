import type { jsPDF } from "jspdf";

/** Taille maximale du logo dans les PDF, en millimètres. */
export const LOGO_MAX_W = 40;
export const LOGO_MAX_H = 22;

const round = (n: number) => Math.round(n * 100) / 100;

/** Taille du logo dans le PDF : proportions gardées, au plus 40 × 22 mm. Dimensions invalides : null. */
export function fitLogo(width: number, height: number): { w: number; h: number } | null {
  if (!(width > 0 && height > 0)) return null;
  const s = Math.min(LOGO_MAX_W / width, LOGO_MAX_H / height);
  return { w: round(width * s), h: round(height * s) };
}

/** Taille du logo dans le PDF s'il est lisible ; logo absent ou illisible : null. */
export function logoSize(doc: jsPDF, logo: string | null | undefined): { w: number; h: number; type: string } | null {
  if (!logo) return null;
  try {
    const p = doc.getImageProperties(logo);
    const size = fitLogo(p.width, p.height);
    return size ? { ...size, type: p.fileType } : null;
  } catch {
    return null;
  }
}

/** Dessine le logo s'il est lisible et renvoie sa taille ; logo absent ou illisible : rien n'est dessiné, null. */
export function drawLogo(doc: jsPDF, logo: string | null | undefined, x: number, y: number): { w: number; h: number } | null {
  const size = logoSize(doc, logo);
  if (!size || !logo) return null;
  try {
    doc.addImage(logo, size.type, x, y, size.w, size.h);
    return { w: size.w, h: size.h };
  } catch {
    return null;
  }
}

const toBase64 = (bytes: Uint8Array) => {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};

/** Convertit un logo WEBP en PNG dans le navigateur (le PDF ne lit que PNG et JPEG). Hors navigateur : null. */
async function webpToPng(bytes: Uint8Array): Promise<string | null> {
  if (typeof document === "undefined" || typeof createImageBitmap === "undefined") return null;
  const bitmap = await createImageBitmap(new Blob([bytes as BlobPart], { type: "image/webp" }));
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0);
  return canvas.toDataURL("image/png");
}

/**
 * Charge le logo de la marque pour un PDF (adresse publique du stockage).
 * Toute erreur (adresse vide, réponse en erreur, format inconnu) renvoie null : le PDF se fait sans logo.
 */
export async function loadLogoForPdf(
  url: string | null | undefined,
  fetchImpl: typeof fetch = fetch,
  convertWebp: (bytes: Uint8Array) => Promise<string | null> = webpToPng,
): Promise<string | null> {
  if (!url) return null;
  try {
    const res = await fetchImpl(url);
    if (!res.ok) return null;
    const bytes = new Uint8Array(await res.arrayBuffer());
    const isPng = bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
    const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    const isWebp = String.fromCharCode(...bytes.subarray(0, 4)) === "RIFF" && String.fromCharCode(...bytes.subarray(8, 12)) === "WEBP";
    if (isPng) return `data:image/png;base64,${toBase64(bytes)}`;
    if (isJpeg) return `data:image/jpeg;base64,${toBase64(bytes)}`;
    if (isWebp) return await convertWebp(bytes);
    return null;
  } catch {
    return null;
  }
}
