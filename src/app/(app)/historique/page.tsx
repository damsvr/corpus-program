import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { MODULE_META } from "@/lib/profiles";
import { formatDateFr } from "@/lib/format";
import { ProgressSection, type ProgressQuery } from "@/components/progress-section";

export const metadata = { title: "Historique — Corpus Program" };

export default async function HistoriquePage({ searchParams }: { searchParams: Promise<ProgressQuery> }) {
  const [user, query] = await Promise.all([requireUser(), searchParams]);
  const sessions = await db.sessionLog.findMany({
    where: { userId: user.id, endedAt: { not: null } },
    orderBy: { endedAt: "desc" },
    take: 60,
    include: { day: { select: { titre: true } }, voiceNote: { select: { durationSec: true } } },
  });

  return (
    <div className="space-y-8">
      <div>
        <p className="eyebrow !text-brand">Progression</p>
        <h1 className="mt-1 text-4xl font-extrabold uppercase">Historique</h1>
      </div>

      <ProgressSection userId={user.id} goal={user.sessionsPerWeek} query={query} basePath="/historique" />

      <section className="space-y-3">
        <p className="eyebrow">Activités · {sessions.length} séance(s)</p>
        {sessions.length === 0 && <p className="text-muted">Aucune séance réalisée pour l&apos;instant.</p>}
        <ul className="space-y-3">
          {sessions.map((s) => (
            <li key={s.id} className="rounded-3xl border border-line bg-card p-5">
              <p className="text-base font-bold uppercase">
                {s.day.titre}
                {s.module && <span className="text-accent"> · {MODULE_META[s.module].label}</span>}
              </p>
              <p className="eyebrow mt-2">
                {formatDateFr(s.endedAt!)} · {s.durationMin} min · volume {Math.round(s.volumeKg)} kg
              </p>
              {s.wodScore && <p className="mt-1 text-sm text-accent">Score WOD : {s.wodScore}</p>}
              {(s.comment || s.voiceNote) && (
                <p className="mt-2 text-[0.7rem] uppercase tracking-[0.12em] text-brand">✓ Feedback envoyé au coach</p>
              )}
              <Link
                href={`/partager/${s.id}`}
                className="mt-3 inline-block rounded-full border border-accent/40 px-4 py-2 text-[0.68rem] font-bold uppercase tracking-[0.14em] text-accent"
              >
                Partager
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
