import Link from "next/link";
import { db } from "@/lib/db";
import { requireCoach } from "@/lib/session";
import { PROFILE_META } from "@/lib/profiles";
import { formatDateFr } from "@/lib/format";
import { weeklySessions } from "@/lib/progress";

export const metadata = { title: "Athlètes — Corpus Program" };

/** Coach : tous les athlètes, les plus actifs récemment d'abord, avec lien vers leur progression. */
export default async function AthletesPage() {
  await requireCoach();
  const since = new Date(Date.now() - 28 * 86400000);
  const athletes = await db.user.findMany({
    where: { role: "ATHLETE" },
    select: {
      id: true,
      name: true,
      email: true,
      activeProfile: true,
      sessionsPerWeek: true,
      createdAt: true,
      // Assez pour couvrir 4 semaines, même à 5 séances × 3 modules Functional.
      sessions: { where: { endedAt: { not: null } }, orderBy: { endedAt: "desc" }, take: 80, select: { dayId: true, endedAt: true } },
    },
  });
  const rows = athletes
    .map((a) => ({
      ...a,
      last: a.sessions[0]?.endedAt ?? null,
      // Une séance = un jour du programme fait à une date (modules Functional fusionnés), comme dans la progression.
      recent: weeklySessions(
        a.sessions.filter((s) => s.endedAt! >= since).map((s) => ({ date: s.endedAt!, dayId: s.dayId, durationMin: null })),
        since,
        new Date(),
      ).reduce((n, w) => n + w.count, 0),
    }))
    .sort((x, y) => (+(y.last ?? 0) - +(x.last ?? 0)) || +y.createdAt - +x.createdAt);

  return (
    <div className="space-y-6">
      <Link href="/profil" className="eyebrow !text-brand">
        ← Profil
      </Link>
      <div>
        <p className="eyebrow !text-brand">Coach</p>
        <h1 className="mt-1 text-3xl font-extrabold uppercase leading-tight">Athlètes</h1>
        <p className="mt-2 text-sm text-muted">
          {rows.length} athlète(s). Touche un nom pour voir sa progression : régularité, charges, gym et cardio.
        </p>
      </div>

      {rows.length === 0 && <p className="text-muted">Aucun athlète inscrit pour l&apos;instant.</p>}

      <ul className="space-y-2">
        {rows.map((a) => (
          <li key={a.id}>
            <Link href={`/athletes/${a.id}`} className="block rounded-3xl border border-line bg-card px-5 py-4">
              <p className="font-bold">{a.name?.trim() || a.email}</p>
              <p className="eyebrow mt-1">
                {PROFILE_META[a.activeProfile].label} · {a.recent} séance(s) sur 4 sem. (objectif {a.sessionsPerWeek}/sem.)
              </p>
              <p className="mt-1 text-xs text-muted">
                {a.last ? `Dernière séance le ${formatDateFr(a.last)}` : "Pas encore de séance"}
              </p>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
