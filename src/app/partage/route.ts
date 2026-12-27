/**
 * Lien de partage de la landing (WhatsApp, Messenger, e-mail, bouche-à-oreille) :
 * www.dscoachonline.com/partage → /?src=partage, que le middleware laisse passer
 * (cf. src/lib/landing-gate.ts) ; les inscrits sont comptés en « partage ».
 * Redirection relative : indépendante de l'hôte interne derrière le proxy Render.
 */
export function GET() {
  return new Response(null, { status: 308, headers: { Location: "/?src=partage" } });
}
