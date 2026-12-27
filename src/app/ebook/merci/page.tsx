import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { getEbook } from "@/lib/ebooks";
import { COACH_INSTAGRAM_HANDLE, COACH_INSTAGRAM_URL } from "@/lib/contact";

export const metadata = { title: "Ton ebook est prêt — DS Coaching", robots: { index: false } };

export default async function EbookMerci({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const { id } = await searchParams;
  const lead = id ? await db.ebookLead.findUnique({ where: { id } }) : null;
  const ebook = getEbook(lead?.ebook);
  if (!lead || !ebook) notFound();

  return (
    <div data-profile="ds" className="min-h-dvh bg-bg">
      <main className="mx-auto max-w-xl space-y-8 px-5 pb-16 pt-12">
        <p className="eyebrow !text-brand">Ebook gratuit</p>
        <h1 className="text-4xl font-extrabold leading-tight">
          Merci {lead.name} ! <span className="grad-text">Ton ebook est prêt.</span>
        </h1>
        <a
          href={`/api/ebook/${lead.id}`}
          className="grad-accent flex w-full items-center justify-center rounded-full px-6 py-4 text-sm font-bold uppercase tracking-[0.14em] text-black"
        >
          Télécharger « {ebook.title} » (PDF)
        </a>
        <p className="text-sm text-muted">
          Garde cette page ou le PDF sur ton téléphone. Commence par les tests du jour 1 (chapitre 5) : ce sont eux qui te montreront tes
          progrès dans 90 jours.
        </p>

        <section className="space-y-4 rounded-3xl border border-accent bg-card p-6">
          <p className="eyebrow !text-accent">Et après les 90 jours ?</p>
          <p className="text-lg font-bold">Passe à Corpus Program, profil Functional.</p>
          <p className="text-sm text-muted">
            Une nouvelle semaine chaque lundi, tes charges en kg, une vidéo pour chaque mouvement et un retour au coach après chaque séance.
          </p>
          <p className="text-sm">
            Ton 1er mois à moitié prix avec le code <strong className="text-accent">{ebook.promoCode}</strong>, à saisir sur la page de
            paiement.
          </p>
          <Link
            href={`/signup?profil=${ebook.profile}&src=ebook`}
            className="flex w-full items-center justify-center rounded-full border border-line px-6 py-4 text-xs font-bold uppercase tracking-[0.14em]"
          >
            Découvrir l&apos;appli
          </Link>
        </section>

        <p className="text-center text-sm text-muted">
          Une question pendant le programme ?{" "}
          <a href={COACH_INSTAGRAM_URL} target="_blank" rel="noopener noreferrer" className="text-brand">
            {COACH_INSTAGRAM_HANDLE}
          </a>
        </p>
      </main>
    </div>
  );
}
