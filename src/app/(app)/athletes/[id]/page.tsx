import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireCoach } from "@/lib/session";
import { PROFILE_META } from "@/lib/profiles";
import { formatDateFr } from "@/lib/format";
import { ProgressSection, type ProgressQuery } from "@/components/progress-section";

export const metadata = { title: "Progression d'un athlète — Corpus Program" };

/** Coach : la même section Progression que l'athlète voit dans son Historique. */
export default async function AthleteProgressPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<ProgressQuery>;
}) {
  await requireCoach();
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const athlete = await db.user.findUnique({
    where: { id },
    select: { id: true, name: true, email: true, activeProfile: true, sessionsPerWeek: true, createdAt: true },
  });
  if (!athlete) notFound();

  return (
    <div className="space-y-6">
      <Link href="/athletes" className="eyebrow !text-brand">
        ← Athlètes
      </Link>
      <div>
        <p className="eyebrow !text-brand">
          {PROFILE_META[athlete.activeProfile].label} · inscrit le {formatDateFr(athlete.createdAt)}
        </p>
        <h1 className="mt-1 text-3xl font-extrabold uppercase leading-tight">{athlete.name?.trim() || athlete.email}</h1>
        {athlete.name && <p className="mt-1 text-sm text-muted">{athlete.email}</p>}
      </div>
      <ProgressSection userId={athlete.id} goal={athlete.sessionsPerWeek} query={query} basePath={`/athletes/${athlete.id}`} />
    </div>
  );
}
