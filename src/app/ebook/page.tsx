import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { DEFAULT_EBOOK, getEbook } from "@/lib/ebooks";
import { COACH_INSTAGRAM_HANDLE, COACH_INSTAGRAM_URL } from "@/lib/contact";
import { EbookForm } from "./ebook-form";

const ebook = getEbook(DEFAULT_EBOOK)!;

export const metadata: Metadata = {
  title: `${ebook.title} : ${ebook.subtitle} — ebook gratuit DS Coaching`,
  description: ebook.pitch,
  openGraph: {
    title: `Ebook gratuit : ${ebook.title}, ${ebook.subtitle}`,
    description: ebook.pitch,
    images: [{ url: ebook.cover, width: 909, height: 1287 }],
    locale: "fr_BE",
  },
};

export default async function EbookPage({ searchParams }: { searchParams: Promise<{ src?: string; utm_source?: string }> }) {
  if (!ebook) notFound();
  const params = await searchParams;
  const source = (params.src ?? params.utm_source)?.slice(0, 40);

  return (
    <div data-profile="ds" className="min-h-dvh bg-bg">
      <main className="mx-auto max-w-5xl px-5 pb-16 pt-8 sm:pt-14">
        <p className="eyebrow !text-brand">DS Coaching · Ebook gratuit</p>
        <div className="mt-6 grid gap-10 lg:grid-cols-[minmax(0,1fr),minmax(0,26rem)] lg:items-start">
          <div className="space-y-6">
            <h1 className="text-4xl font-extrabold uppercase leading-[1.05] sm:text-5xl">
              <span className="grad-text">{ebook.title}</span>
              <span className="mt-2 block text-2xl normal-case sm:text-3xl">{ebook.subtitle}</span>
            </h1>
            <p className="text-lg text-muted">
              Passé 40 ans, on ne s&apos;entraîne pas moins. On s&apos;entraîne mieux. {ebook.pitch}
            </p>
            <div className="flex gap-5">
              <Image
                src={ebook.cover}
                alt={`Couverture de l'ebook ${ebook.title}`}
                width={909}
                height={1287}
                className="h-auto w-32 shrink-0 rounded-xl shadow-2xl sm:w-44"
                priority
              />
              <ul className="space-y-2 text-sm">
                {ebook.inside.map((item) => (
                  <li key={item} className="flex gap-2">
                    <span className="text-accent">✓</span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <div className="space-y-4">
            <EbookForm ebook={ebook.slug} source={source} />
            <p className="text-center text-sm text-muted">
              PDF de 28 pages, à lire sur ton téléphone ou à imprimer.
            </p>
          </div>
        </div>

        <section className="mt-14 rounded-3xl border border-line bg-card2 p-6">
          <p className="eyebrow">Le coach</p>
          <p className="mt-2 text-lg font-bold">Damien, coach, papa et athlète passé 40 ans.</p>
          <p className="mt-2 text-muted">
            Une semaine sur deux, j&apos;ai mon fils avec moi. Ces semaines-là, je m&apos;entraîne avec le temps que j&apos;ai. Ce
            programme, c&apos;est celui que je donnerais à un ami qui veut s&apos;y remettre sans y passer ses soirées.
          </p>
          <a href={COACH_INSTAGRAM_URL} target="_blank" rel="noopener noreferrer" className="mt-4 inline-block text-sm text-brand">
            {COACH_INSTAGRAM_HANDLE} →
          </a>
        </section>
      </main>
      <footer className="border-t border-line">
        <nav className="mx-auto flex max-w-5xl flex-wrap gap-x-5 gap-y-2 px-5 py-8 text-sm text-muted">
          <Link href="/cgv">Conditions générales</Link>
          <Link href="/confidentialite">Confidentialité</Link>
          <Link href="/mentions-legales">Mentions légales</Link>
        </nav>
      </footer>
    </div>
  );
}
