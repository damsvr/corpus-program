import Link from "next/link";
import { db } from "@/lib/db";
import { formatDateFr } from "@/lib/format";
import {
  buildMovements,
  CATEGORY_LABEL,
  fmtNum,
  fmtSeconds,
  parsePeriod,
  periodStart,
  PERIODS,
  readSets,
  streakWeeks,
  weeklySessions,
  type Category,
  type MovementSeries,
  type Period,
} from "@/lib/progress";
import { BarsChart, LineChart } from "@/components/progress-charts";

export type ProgressQuery = { p?: string; c?: string; m?: string };

const CARDIO_RECORDS = [
  { field: "row2000m", label: "Rameur 2000 m" },
  { field: "course5km", label: "Course 5 km" },
] as const;

const pill = (on: boolean) =>
  `rounded-full border px-3 py-1.5 text-[0.66rem] font-bold uppercase tracking-[0.12em] ${
    on ? "grad-accent border-transparent text-black" : "border-line text-muted"
  }`;

function Tile({ label, value, sub, accent }: { label: string; value: string; sub?: string; accent?: boolean }) {
  return (
    <div className="rounded-3xl border border-line bg-card p-4">
      <p className="eyebrow">{label}</p>
      <p className={`mt-1 text-2xl font-extrabold ${accent ? "text-accent" : ""}`}>{value}</p>
      {sub && <p className="mt-0.5 text-[0.7rem] text-muted">{sub}</p>}
    </div>
  );
}

function hours(min: number): string {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  return `${h} h${min % 60 ? String(min % 60).padStart(2, "0") : ""}`;
}

/**
 * Progression d'un athlète : régularité, puis courbes par mouvement (force,
 * gym, cardio). Sert à l'athlète (Historique) et au coach (/athletes/[id]) ;
 * `basePath` garde les filtres dans l'URL (liens sans JS).
 */
export async function ProgressSection({
  userId,
  goal,
  query,
  basePath,
}: {
  userId: string;
  goal: number;
  query: ProgressQuery;
  basePath: string;
}) {
  const period: Period = parsePeriod(query.p);
  const today = new Date();
  const since = periodStart(period, today);
  // Les records se comparent à l'historique d'avant la période.
  const historyFrom = new Date(Math.min(+since, +today - 400 * 86400000));

  const [logs, sessions, cardioPrs] = await Promise.all([
    db.exerciceLog.findMany({
      where: { session: { userId, endedAt: { gte: historyFrom } } },
      select: { sets: true, session: { select: { id: true, endedAt: true } }, exercice: { select: { nom: true, notation: true } } },
    }),
    db.sessionLog.findMany({
      where: { userId, endedAt: { gte: since } },
      select: { endedAt: true, dayId: true, durationMin: true },
    }),
    db.prHistory.findMany({
      where: { userId, field: { in: CARDIO_RECORDS.map((r) => r.field) } },
      orderBy: { at: "asc" },
    }),
  ]);

  const href = (q: ProgressQuery) => {
    const sp = new URLSearchParams();
    const next = { p: period, c: query.c, m: query.m, ...q };
    for (const [k, v] of Object.entries(next)) if (v) sp.set(k, v);
    return `${basePath}?${sp.toString()}`;
  };

  // ── Régularité ──
  const weeks = weeklySessions(
    sessions.map((s) => ({ date: s.endedAt!, dayId: s.dayId, durationMin: s.durationMin })),
    since,
    today,
  );
  const done = weeks.reduce((a, w) => a + w.count, 0);
  const current = weeks[weeks.length - 1]?.count ?? 0;
  // La semaine en cours ne pénalise pas : on ne compte que ce qui a déjà pu être fait.
  const planned = Math.max(1, (weeks.length - 1) * goal + Math.min(goal, current));
  const minutes = sessions.reduce((a, s) => a + (s.durationMin ?? 0), 0);
  const streakMin = Math.min(3, goal);
  const streak = streakWeeks(weeks, streakMin);

  const movements = buildMovements(
    logs.map((l) => ({
      date: l.session.endedAt!,
      sessionId: l.session.id,
      nom: l.exercice.nom,
      notation: l.exercice.notation,
      sets: readSets(l.sets),
    })),
    since,
  );
  const records = movements.reduce(
    (a, m) => a + (m.category === "cardio" ? 0 : (m.points as { record: boolean }[]).filter((p) => p.record).length),
    0,
  );

  const cats = (["force", "gym", "cardio"] as Category[]).filter(
    (c) => movements.some((m) => m.category === c) || (c === "cardio" && cardioPrs.length > 0),
  );
  const cat: Category | null = cats.includes(query.c as Category) ? (query.c as Category) : (cats[0] ?? null);
  const inCat = movements.filter((m) => m.category === cat);
  const selected = inCat.find((m) => m.key === query.m) ?? inCat[0] ?? null;

  if (sessions.length === 0 && movements.length === 0) {
    return (
      <section className="space-y-3">
        <PeriodPills period={period} href={href} />
        <div className="rounded-3xl border border-line bg-card p-5 text-sm text-muted">
          Ta progression apparaîtra ici après tes premières séances : régularité, charges, répétitions et cardio.
        </div>
      </section>
    );
  }

  return (
    <section className="space-y-4">
      <PeriodPills period={period} href={href} />

      <div className="grid grid-cols-2 gap-3">
        <Tile label="Séances" value={String(done)} sub={`sur ${planned} prévues · ${Math.min(100, Math.round((done / planned) * 100))} %`} />
        <Tile label="Série en cours" value={`${streak} sem.`} sub={`au moins ${streakMin} séances`} />
        <Tile label="Temps total" value={hours(minutes)} sub={done ? `${Math.round(minutes / done)} min / séance` : undefined} />
        <Tile label="Records" value={String(records)} sub="sur la période" accent={records > 0} />
      </div>

      <div className="rounded-3xl border border-line bg-card p-4">
        <p className="eyebrow mb-2">Séances par semaine</p>
        <BarsChart
          label={`Séances par semaine, objectif ${goal}`}
          goal={goal}
          bars={weeks.map((w, i) => ({ label: formatDateFr(w.start), value: w.count, current: i === weeks.length - 1 }))}
        />
        <p className="mt-1 text-[0.7rem] text-muted">- - objectif {goal} / semaine · dernière barre, plus sombre = semaine en cours</p>
      </div>

      <div className="rounded-3xl border border-line bg-card p-4">
        {cats.length === 0 ? (
          <p className="text-sm text-muted">
            Note tes kg et tes répétitions pendant la séance : tes courbes de force, de gym et de cardio apparaîtront ici.
          </p>
        ) : (
          <>
            <div className="flex gap-2">
              {cats.map((c) => (
                <Link key={c} href={href({ c, m: undefined })} scroll={false} className={pill(c === cat)}>
                  {CATEGORY_LABEL[c]}
                </Link>
              ))}
            </div>
            {inCat.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {inCat.slice(0, 12).map((m) => (
                  <Link
                    key={m.key}
                    href={href({ c: cat ?? undefined, m: m.key })}
                    scroll={false}
                    className={`rounded-full border px-2.5 py-1 text-[0.7rem] ${
                      m.key === selected?.key ? "border-accent text-accent" : "border-line text-muted"
                    }`}
                  >
                    {m.name}
                  </Link>
                ))}
              </div>
            )}
            {selected && <MovementDetail m={selected} />}
            {cat === "cardio" && <CardioRecords rows={cardioPrs} />}
          </>
        )}
      </div>
    </section>
  );
}

function PeriodPills({ period, href }: { period: Period; href: (q: ProgressQuery) => string }) {
  return (
    <div className="flex gap-2">
      {(Object.keys(PERIODS) as Period[]).map((p) => (
        <Link key={p} href={href({ p })} scroll={false} className={pill(p === period)}>
          {PERIODS[p].label}
        </Link>
      ))}
    </div>
  );
}

function Delta({ text }: { text: string | null }) {
  return text ? <span className="text-xs text-accent">{text}</span> : null;
}

function MovementDetail({ m }: { m: MovementSeries }) {
  const since = formatDateFr(m.points[0].date);
  if (m.category === "force") {
    const best = Math.max(...m.points.map((p) => p.kg));
    const gain = best - m.points[0].kg;
    return (
      <div className="mt-4 space-y-2">
        <div className="flex items-baseline gap-2">
          <span className="text-3xl font-extrabold">{fmtNum(best)} kg</span>
          <Delta text={gain > 0 ? `+${fmtNum(gain)} kg depuis le ${since}` : null} />
        </div>
        <LineChart
          label={`${m.name} : meilleure charge par séance`}
          points={m.points.map((p) => ({
            label: formatDateFr(p.date),
            value: p.kg,
            star: p.record,
            title: `${formatDateFr(p.date)} · ${fmtNum(p.kg)} kg${p.reps ? ` × ${p.reps}` : ""}`,
          }))}
          ghost={m.points.map((p) => p.e1rm)}
          format={(v) => fmtNum(Math.round(v))}
        />
        <p className="text-[0.7rem] text-muted">● meilleure série du jour · ★ record · - - 1RM estimé</p>
        <History
          rows={m.points
            .slice(-5)
            .reverse()
            .map((p) => [formatDateFr(p.date), `${fmtNum(p.kg)} kg${p.reps ? ` × ${p.reps}` : ""}`, `1RM ≈ ${fmtNum(p.e1rm)} kg`])}
        />
      </div>
    );
  }
  if (m.category === "gym") {
    const best = Math.max(...m.points.map((p) => p.maxReps));
    const gain = best - m.points[0].maxReps;
    return (
      <div className="mt-4 space-y-2">
        <div className="flex items-baseline gap-2">
          <span className="text-3xl font-extrabold">{best} reps</span>
          <Delta text={gain > 0 ? `+${gain} reps depuis le ${since}` : null} />
        </div>
        <LineChart
          label={`${m.name} : répétitions sur la meilleure série`}
          points={m.points.map((p) => ({
            label: formatDateFr(p.date),
            value: p.maxReps,
            star: p.record,
            title: `${formatDateFr(p.date)} · ${p.maxReps} reps (total ${p.totalReps})`,
          }))}
        />
        <p className="text-[0.7rem] text-muted">● meilleure série (reps d&apos;affilée) · ★ record</p>
        <History
          rows={m.points
            .slice(-5)
            .reverse()
            .map((p) => [formatDateFr(p.date), `max ${p.maxReps} reps${p.kg ? ` · ${fmtNum(p.kg)} kg` : ""}`, `total ${p.totalReps}`])}
        />
      </div>
    );
  }
  const meters = m.points.reduce((a, p) => a + p.meters, 0);
  const seconds = m.points.reduce((a, p) => a + p.seconds, 0);
  const cal = m.points.reduce((a, p) => a + p.cal, 0);
  const unit: "m" | "s" | "cal" = meters ? "m" : seconds ? "s" : "cal";
  const val = (p: { meters: number; seconds: number; cal: number }) =>
    unit === "m" ? p.meters / 1000 : unit === "s" ? p.seconds / 60 : p.cal;
  const fmt = (v: number) => (unit === "m" ? `${fmtNum(v)} km` : unit === "s" ? `${Math.round(v)} min` : `${Math.round(v)} cal`);
  return (
    <div className="mt-4 space-y-2">
      <div className="flex items-baseline gap-2">
        <span className="text-3xl font-extrabold">{fmt(val({ meters, seconds, cal }))}</span>
        <span className="text-xs text-muted">sur la période · {m.points.length} séance(s)</span>
      </div>
      <LineChart
        label={`${m.name} : volume par séance`}
        points={m.points.map((p) => ({ label: formatDateFr(p.date), value: Math.round(val(p) * 10) / 10, title: `${formatDateFr(p.date)} · ${fmt(val(p))}` }))}
        format={(v) => fmtNum(Math.round(v * 10) / 10)}
      />
      <p className="text-[0.7rem] text-muted">Volume fait par séance ({unit === "m" ? "km" : unit === "s" ? "minutes" : "calories"}), d&apos;après les séries validées.</p>
    </div>
  );
}

function CardioRecords({ rows }: { rows: { field: string; value: number; at: Date }[] }) {
  const items = CARDIO_RECORDS.map((r) => ({ ...r, points: rows.filter((x) => x.field === r.field) })).filter((r) => r.points.length);
  if (items.length === 0) {
    return <p className="mt-4 text-[0.7rem] text-muted">Tes temps sur 2000 m rameur et 5 km course (Profil › Records) s&apos;afficheront ici.</p>;
  }
  return (
    <div className="mt-5 space-y-4 border-t border-line pt-4">
      {items.map((r) => {
        const last = r.points[r.points.length - 1].value;
        const first = r.points[0].value;
        return (
          <div key={r.field} className="space-y-1">
            <div className="flex items-baseline gap-2">
              <span className="eyebrow">{r.label}</span>
              <span className="text-xl font-extrabold">{fmtSeconds(last)}</span>
              <Delta text={first > last ? `−${fmtSeconds(first - last)} depuis le ${formatDateFr(r.points[0].at)}` : null} />
            </div>
            {r.points.length > 1 && (
              <LineChart
                height={110}
                invert
                label={`${r.label} : évolution du temps`}
                points={r.points.map((p) => ({ label: formatDateFr(p.at), value: p.value, title: `${formatDateFr(p.at)} · ${fmtSeconds(p.value)}` }))}
                format={fmtSeconds}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}

function History({ rows }: { rows: string[][] }) {
  return (
    <table className="w-full text-xs">
      <tbody>
        {rows.map((r, i) => (
          <tr key={i} className="border-t border-line">
            <td className="py-1.5 text-muted">{r[0]}</td>
            <td className="py-1.5">{r[1]}</td>
            <td className="py-1.5 text-right text-muted">{r[2]}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
