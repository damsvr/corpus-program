import { normalizeSource } from "@/lib/billing";

/**
 * La landing (/) n'est montrée qu'aux visiteurs venus d'Instagram ou de
 * TikTok (décision du coach) : lien de bio avec ?src=ig / ?src=tt (ou
 * variantes ig-story, tt-dm…), ou navigateur intégré de l'appli qui envoie
 * un Referer instagram.com / tiktok.com. Le visiteur reconnu garde l'accès
 * 30 jours (cookie), pour revenir sur la landing ou la recharger. Les autres
 * visiteurs de / vont sur /login comme avant.
 */
export const SOCIAL_COOKIE = "cp_social";
export const SOCIAL_COOKIE_MAX_AGE = 60 * 60 * 24 * 30;
// « partage » : lien de partage du coach (www…/partage → /?src=partage), ouvert à tous.
const SOCIAL = new Set(["instagram", "tiktok", "partage"]);

export function socialFromSrc(src: string | null | undefined): string | null {
  const s = normalizeSource(src);
  return s && SOCIAL.has(s) ? s : null;
}

export function socialFromReferer(referer: string | null | undefined): string | null {
  if (!referer) return null;
  let host: string;
  try {
    host = new URL(referer).hostname.toLowerCase();
  } catch {
    return null;
  }
  const is = (d: string) => host === d || host.endsWith(`.${d}`);
  if (is("instagram.com")) return "instagram";
  if (is("tiktok.com")) return "tiktok";
  return null;
}

/** Source sociale du visiteur de la landing, ou null s'il doit aller sur /login. */
export function landingSource(opts: { src?: string | null; utmSource?: string | null; referer?: string | null; cookie?: string | null }): string | null {
  return (
    socialFromSrc(opts.src) ??
    socialFromSrc(opts.utmSource) ??
    socialFromReferer(opts.referer) ??
    socialFromSrc(opts.cookie)
  );
}
