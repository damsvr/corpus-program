/**
 * Ebooks gratuits de DS Coaching, distribués contre un prénom et un e-mail
 * (page /ebook). Le PDF vit dans src/assets/ebooks (pas dans public/) : il
 * n'est servi qu'aux personnes qui ont fait la demande, par /api/ebook/[id].
 * Texte source et mise en page : docs/ebooks/.
 */
export type Ebook = {
  slug: string;
  title: string;
  subtitle: string;
  pitch: string;
  /** Fichier sous src/assets/ebooks. */
  file: string;
  /** Visuel de couverture servi depuis public/. */
  cover: string;
  /** Profil Corpus Program proposé à la suite de l'ebook. */
  profile: "crossfit" | "hybrid" | "functional";
  promoCode: string;
  inside: string[];
};

export const EBOOKS: Record<string, Ebook> = {
  "20-minutes-chrono": {
    slug: "20-minutes-chrono",
    title: "20 minutes chrono",
    subtitle: "90 jours pour se mettre en forme",
    pitch:
      "Le programme pour les parents et les 40 ans et plus : 3 séances de 20 minutes par semaine, à la maison ou à la salle, avec ton poids de corps et une kettlebell ou une paire d'haltères.",
    file: "20-minutes-chrono.pdf",
    cover: "/ebooks/20-minutes-chrono.jpg",
    profile: "functional",
    promoCode: "EBOOK50",
    inside: [
      "Le plan complet sur 13 semaines : 3 séances + 1 bonus, détaillées semaine par semaine",
      "La séance type de 20 minutes : préparation, travail, retour au calme",
      "Les tests du jour 1, à refaire en semaine 13 pour voir tes progrès",
      "Quoi faire quand la semaine déraille, sans culpabiliser",
      "La nutrition sans régime, inspirée de la Crète et de la Sardaigne",
      "9 idées de repas simples et rapides pour toute la famille",
      "Le calendrier des 90 jours à cocher",
    ],
  },
};

export const DEFAULT_EBOOK = "20-minutes-chrono";

export function getEbook(slug: string | null | undefined): Ebook | null {
  return (slug && EBOOKS[slug]) || null;
}

/** E-mail normalisé pour éviter les doublons (casse, espaces). */
export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

/** Nom de fichier proposé au téléchargement. */
export function downloadName(e: Ebook): string {
  return `DS-Coaching-${e.slug}.pdf`;
}
