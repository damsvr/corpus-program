/**
 * Progression d'un athlète, calculée uniquement à partir de ce qu'il a noté en
 * séance (kg / reps par série validée) : régularité, charges (force),
 * répétitions (gym) et volume cardio. Rien n'est inventé : un mouvement sans
 * donnée n'a pas de courbe. Les records d'une séance (`sessionRecords`) se
 * comparent aux PR du profil, pour proposer de les mettre à jour.
 */
import { parseHoldSeconds, parseNotation, startOfWeek } from "@/lib/format";
import { LIFT_LABEL, type Lift, type PrValues } from "@/lib/load-calc";
import { hasVariants } from "@/lib/variants";
import { movementKey } from "@/lib/video";
import { shortExerciceName } from "@/lib/share";

// ─── Période ────────────────────────────────────────────────────────────────

export const PERIODS = {
  "4s": { label: "4 sem.", days: 28 },
  "3m": { label: "3 mois", days: 91 },
  "1a": { label: "1 an", days: 365 },
} as const;
export type Period = keyof typeof PERIODS;

export function parsePeriod(raw: string | undefined | null): Period {
  return raw && raw in PERIODS ? (raw as Period) : "3m";
}

/** Lundi de la semaine qui contient (aujourd'hui − durée de la période). */
export function periodStart(p: Period, today: Date): Date {
  const d = new Date(today);
  d.setDate(d.getDate() - PERIODS[p].days + 1);
  return startOfWeek(d);
}

// ─── Catégories de mouvements ──────────────────────────────────────────────

export type Category = "force" | "gym" | "cardio";
export const CATEGORY_LABEL: Record<Category, string> = { force: "Force", gym: "Gym", cardio: "Cardio" };

const CARDIO: [RegExp, string][] = [
  [/^(row|rameur|rowing erg|concept ?2)\b/, "Rameur"],
  [/^(run|running|course|sprint|footing|jog|jogging|tapis)\b/, "Course"],
  [/^(bike|bike erg|assault|echo|air ?bike|velo|airdyne)\b/, "Vélo"],
  [/^(ski|ski ?erg|skierg)\b/, "SkiErg"],
];

const GYM =
  /pull ?up|chin ?up|muscle ?up|\bhspu\b|handstand|toes ?to ?bar|\bt2b\b|knees ?to ?elbows?|\bk2e\b|\bdips?\b|push ?ups?|pompes?|ring rows?|rope climb|pistol|\bl ?sit\b|wall walk|traction|burpee|double ?unders?|single ?unders?|hollow|v ?ups?|sit ?ups?|ghd/;

/** Modalité cardio (« Rameur », « Course »…) d'après le début du nom, ou null. */
export function cardioModality(nom: string): string | null {
  const key = movementKey(nom);
  for (const [re, label] of CARDIO) if (re.test(key)) return label;
  return null;
}

/** Catégorie d'un mouvement ; `hasKg` : l'athlète a noté une charge. */
export function movementCategory(nom: string, hasKg: boolean): Category | null {
  if (cardioModality(nom)) return "cardio";
  if (GYM.test(movementKey(nom))) return "gym";
  return hasKg ? "force" : null;
}

// ─── Séries notées ─────────────────────────────────────────────────────────

export type LoggedSet = { kg: number | null; reps: number | null; done: boolean };
export type ExerciseLogRow = { date: Date; sessionId: string; nom: string; notation: string | null; sets: LoggedSet[] };

/** Lit le JSON `ExerciceLog.sets` sans faire confiance à sa forme. */
export function readSets(raw: unknown): LoggedSet[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((s) => {
    const o = (s ?? {}) as Record<string, unknown>;
    const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null);
    return { kg: n(o.kg), reps: n(o.reps), done: o.done === true };
  });
}

const round1 = (v: number) => Math.round(v * 10) / 10;
const roundHalf = (v: number) => Math.round(v * 2) / 2;

/** 1RM estimé (Epley), seulement de 1 à 10 répétitions. */
export function estimate1RM(kg: number, reps: number | null): number {
  if (!reps || reps <= 1) return kg;
  if (reps > 10) return kg;
  return roundHalf(kg * (1 + reps / 30));
}

/** Quantité d'une série cardio d'après la prescription : « 500 m », « 2 km », « 15 cal », « 30'' », « 4' ». */
export function cardioAmount(reps: string): { meters: number; seconds: number; cal: number } {
  const out = { meters: 0, seconds: 0, cal: 0 };
  const dist = reps.match(/(\d+(?:[.,]\d+)?)\s*(km|m)(?![a-zà-ü])/i);
  if (dist) {
    const v = parseFloat(dist[1].replace(",", "."));
    out.meters = dist[2].toLowerCase() === "km" ? v * 1000 : v;
    return out;
  }
  const cal = reps.match(/(\d+)\s*(?:k?cal)\b/i);
  if (cal) {
    out.cal = parseInt(cal[1], 10);
    return out;
  }
  out.seconds = parseHoldSeconds(reps) ?? 0;
  return out;
}

// ─── Courbes par mouvement ─────────────────────────────────────────────────

export type ForcePoint = { date: Date; kg: number; reps: number | null; e1rm: number; record: boolean };
export type GymPoint = { date: Date; maxReps: number; totalReps: number; kg: number | null; record: boolean };
export type CardioPoint = { date: Date; meters: number; seconds: number; cal: number };

export type MovementSeries =
  | { category: "force"; key: string; name: string; points: ForcePoint[] }
  | { category: "gym"; key: string; name: string; points: GymPoint[] }
  | { category: "cardio"; key: string; name: string; points: CardioPoint[] };

type Acc = { key: string; names: Map<string, number>; category: Category; bySession: Map<string, { date: Date; sets: LoggedSet[]; reps: string }[]> };

/**
 * Regroupe les séries validées par mouvement (`movementKey`, variantes de nom
 * fusionnées) puis par séance. Les records se comparent à tout l'historique
 * fourni ; seuls les points à partir de `since` sont renvoyés. Les mouvements
 * nommés « A (RX) / B (scaled) » sont ignorés : on ne sait pas lequel a été fait.
 */
export function buildMovements(rows: ExerciseLogRow[], since: Date): MovementSeries[] {
  const acc = new Map<string, Acc>();
  for (const r of rows) {
    if (hasVariants({ nom: r.nom, notation: null, charge: null, repos: null })) continue;
    const done = r.sets.filter((s) => s.done);
    if (done.length === 0) continue;
    const modality = cardioModality(r.nom);
    const category = movementCategory(r.nom, done.some((s) => s.kg));
    if (!category) continue;
    const key = modality ? `cardio:${modality}` : movementKey(r.nom);
    if (!key) continue;
    const a = acc.get(key) ?? { key, names: new Map(), category, bySession: new Map() };
    const name = modality ?? shortExerciceName(r.nom);
    a.names.set(name, (a.names.get(name) ?? 0) + 1);
    const list = a.bySession.get(r.sessionId) ?? [];
    list.push({ date: r.date, sets: done, reps: parseNotation(r.notation).reps });
    a.bySession.set(r.sessionId, list);
    acc.set(key, a);
  }

  const out: MovementSeries[] = [];
  for (const a of acc.values()) {
    const name = [...a.names.entries()].sort((x, y) => y[1] - x[1])[0][0];
    const sessions = [...a.bySession.values()].map((l) => ({ date: l[0].date, items: l })).sort((x, y) => +x.date - +y.date);

    if (a.category === "force") {
      let prevBest = 0;
      const points: ForcePoint[] = [];
      for (const s of sessions) {
        const sets = s.items.flatMap((i) => i.sets).filter((x) => x.kg);
        if (sets.length === 0) continue;
        const top = sets.reduce((b, x) => (x.kg! > b.kg! || (x.kg === b.kg && (x.reps ?? 0) > (b.reps ?? 0)) ? x : b));
        const e1rm = Math.max(...sets.map((x) => estimate1RM(x.kg!, x.reps)));
        const record = prevBest > 0 && top.kg! > prevBest;
        prevBest = Math.max(prevBest, top.kg!);
        points.push({ date: s.date, kg: top.kg!, reps: top.reps, e1rm, record });
      }
      const shown = points.filter((p) => p.date >= since);
      if (shown.length) out.push({ category: "force", key: a.key, name, points: shown });
    } else if (a.category === "gym") {
      let prevMax = 0;
      const points: GymPoint[] = [];
      for (const s of sessions) {
        const sets = s.items.flatMap((i) => i.sets).filter((x) => x.reps);
        if (sets.length === 0) continue;
        const maxReps = Math.max(...sets.map((x) => x.reps!));
        const totalReps = sets.reduce((t, x) => t + x.reps!, 0);
        const kgs = sets.map((x) => x.kg).filter((x): x is number => !!x);
        const record = prevMax > 0 && maxReps > prevMax;
        prevMax = Math.max(prevMax, maxReps);
        points.push({ date: s.date, maxReps, totalReps, kg: kgs.length ? Math.max(...kgs) : null, record });
      }
      const shown = points.filter((p) => p.date >= since);
      if (shown.length) out.push({ category: "gym", key: a.key, name, points: shown });
    } else {
      const points: CardioPoint[] = sessions
        .filter((s) => s.date >= since)
        .map((s) => {
          const t = { meters: 0, seconds: 0, cal: 0 };
          for (const i of s.items) {
            const one = cardioAmount(i.reps);
            t.meters += one.meters * i.sets.length;
            t.seconds += one.seconds * i.sets.length;
            t.cal += one.cal * i.sets.length;
          }
          return { date: s.date, ...t };
        })
        .filter((p) => p.meters || p.seconds || p.cal);
      if (points.length) out.push({ category: "cardio", key: a.key, name, points });
    }
  }
  // Les mouvements les plus travaillés d'abord.
  return out.sort((x, y) => y.points.length - x.points.length || x.name.localeCompare(y.name, "fr"));
}

// ─── Régularité ────────────────────────────────────────────────────────────

export type SessionRow = { date: Date; dayId: string; durationMin: number | null };

const dayStamp = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

/**
 * Séances par semaine (lundi → dimanche) de `from` à `to`. Une séance = un jour
 * du programme fait à une date : les 3 modules Functional d'un même jour
 * comptent pour une.
 */
export function weeklySessions(rows: SessionRow[], from: Date, to: Date): { start: Date; count: number }[] {
  const weeks: { start: Date; count: number }[] = [];
  for (let w = startOfWeek(from); w <= to; w = new Date(w.getFullYear(), w.getMonth(), w.getDate() + 7)) {
    weeks.push({ start: w, count: 0 });
  }
  const seen = new Set<string>();
  for (const r of rows) {
    const id = `${r.dayId}|${dayStamp(r.date)}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const ws = +startOfWeek(r.date);
    const w = weeks.find((x) => +x.start === ws);
    if (w) w.count += 1;
  }
  return weeks;
}

/** Semaines consécutives (jusqu'à la semaine en cours) avec au moins `min` séances ; la semaine en cours ne casse pas la série. */
export function streakWeeks(weeks: { count: number }[], min: number): number {
  let n = 0;
  for (let i = weeks.length - 1; i >= 0; i--) {
    if (weeks[i].count >= min) n += 1;
    else if (i === weeks.length - 1) continue;
    else break;
  }
  return n;
}

// ─── Records d'une séance (pour mettre à jour le profil) ──────────────────

// Seuls les noms « purs » du lift comptent : un push press ou un sumo deadlift
// ne remplace pas le PR de développé militaire ou de soulevé de terre.
const PURE_LIFTS: Record<Lift, string[]> = {
  backSquatKg: ["back squat", "squat", "squat arriere"],
  frontSquatKg: ["front squat", "squat avant"],
  souleveDeTerreKg: ["deadlift", "conventional deadlift", "souleve de terre", "sdt"],
  developpeCoucheKg: ["bench press", "bench", "developpe couche"],
  developpeMilitaireKg: ["strict press", "shoulder press", "military press", "press", "developpe militaire"],
  arracheKg: ["snatch", "squat snatch", "full snatch", "arrache"],
  epauleJeteKg: ["clean jerk", "clean and jerk", "c j", "squat clean jerk", "epaule jete"],
};

export function pureLift(nom: string): Lift | null {
  const key = movementKey(nom);
  for (const [lift, names] of Object.entries(PURE_LIFTS) as [Lift, string[]][]) if (names.includes(key)) return lift;
  return null;
}

export type SessionRecord = { field: Lift; label: string; kg: number; previous: number };

/** Lifts de la séance dont la meilleure série validée dépasse le PR du profil (PR vide : rien à proposer). */
export function sessionRecords(logs: { nom: string; sets: LoggedSet[] }[], prs: PrValues | null): SessionRecord[] {
  const best = new Map<Lift, number>();
  for (const l of logs) {
    const lift = pureLift(l.nom);
    if (!lift) continue;
    for (const s of l.sets) if (s.done && s.kg && s.reps) best.set(lift, Math.max(best.get(lift) ?? 0, s.kg));
  }
  const out: SessionRecord[] = [];
  for (const [field, kg] of best) {
    const previous = prs?.[field] ?? null;
    if (previous && kg > previous) out.push({ field, label: LIFT_LABEL[field], kg: round1(kg), previous });
  }
  return out;
}

// ─── Affichage ─────────────────────────────────────────────────────────────

const nf = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });
export const fmtNum = (v: number) => nf.format(v);

/** 465 → « 7:45 » ; 3725 → « 1:02:05 ». */
export function fmtSeconds(total: number): string {
  const s = Math.round(total);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

/** « 7:45 » → 465 ; sinon null. */
export function parseMmss(v: string | null | undefined): number | null {
  const m = v?.trim().match(/^(\d{1,2}):([0-5]\d)$/);
  return m ? parseInt(m[1], 10) * 60 + parseInt(m[2], 10) : null;
}
