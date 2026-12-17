/**
 * Prévient le coach à chaque inscription : la ligne part vers un script Google
 * Apps Script (docs/inscriptions-google-sheet.md) qui l'ajoute à une Google
 * Sheet et envoie un e-mail au coach. Sans `SIGNUP_WEBHOOK_URL`, rien n'est
 * envoyé (l'inscription n'en dépend jamais).
 */

export type SignupRow = {
  date: string;
  nom: string;
  email: string;
  profil: string;
  source: string;
  recontact: string;
  role: string;
};

const ORIGINS: Record<string, string> = { instagram: "Instagram", tiktok: "TikTok", youtube: "YouTube", facebook: "Facebook" };

export function signupRow(u: {
  createdAt: Date;
  name: string | null;
  email: string;
  role: string;
  profileLabel: string | null;
  accessLabel: string | null;
  /** Provenance enregistrée (`User.signupSource` : instagram, tiktok…). */
  origin?: string | null;
  marketingOptIn: boolean;
}): SignupRow {
  const origin = u.origin && u.origin !== "lien-gratuit" ? (ORIGINS[u.origin] ?? u.origin) : null;
  const base = u.accessLabel ? `Lien d'accès : ${u.accessLabel}` : "Inscription directe";
  return {
    date: u.createdAt.toISOString(),
    nom: u.name?.trim() || "",
    email: u.email,
    profil: u.profileLabel ?? "à choisir (quiz)",
    source: origin ? `${base} (${origin})` : base,
    // Case « être recontacté », décochée par défaut, proposée à tous les inscrits.
    recontact: u.marketingOptIn ? "oui" : "non",
    role: u.role === "COACH" ? "Coach" : "Athlète",
  };
}

export const signupWebhookConfigured = () => !!process.env.SIGNUP_WEBHOOK_URL;

/** Envoie la ligne ; renvoie une erreur lisible au lieu de lever (jamais bloquant pour l'inscription). */
export async function sendSignup(row: SignupRow, opts: { test?: boolean } = {}): Promise<{ ok: true } | { ok: false; error: string }> {
  const url = process.env.SIGNUP_WEBHOOK_URL;
  if (!url) return { ok: false, error: "Google Sheet non configurée (variable SIGNUP_WEBHOOK_URL absente)." };
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ secret: process.env.SIGNUP_WEBHOOK_SECRET ?? "", test: !!opts.test, ...row }),
      redirect: "follow",
      signal: AbortSignal.timeout(10_000),
    });
    const text = await res.text();
    if (!res.ok) return { ok: false, error: `Le script a répondu ${res.status}.` };
    if (/"ok"\s*:\s*false/.test(text)) return { ok: false, error: `Le script a refusé : ${text.slice(0, 200)}` };
    return { ok: true };
  } catch (e) {
    return { ok: false, error: `Envoi impossible : ${(e as Error).message}` };
  }
}
