import { parseRestSeconds } from "@/lib/format";
import { restGroups } from "@/lib/rest-plan";
import { alternates, parseWodFormat } from "@/lib/wod-format";

type PlanExercice = { repos: string | null; sets: number; notation?: string | null };

/**
 * Comment un bloc de travail (non-WOD) se déroule à l'écran :
 * - interval : « Every X:XX × N » / EMOM — un round démarre à heure fixe ; `slots` dit à quels rounds (0-based)
 *   revient chaque mouvement : tous (circuit), un sur deux (alternance), ou sa tranche (« 3×8 » puis « 1×max ») ;
 * - sets : « N séries de » un même enchaînement (un mouvement ou un superset), repos entre les séries ;
 * - sequence : mouvements indépendants, chacun avec ses propres séries (montée en charge, séries droites mixtes).
 */
export type BlocPlan =
  | { kind: "interval"; total: number; roundSeconds: number; slots: number[][] }
  | { kind: "sets"; total: number; restSeconds: number | null }
  | { kind: "sequence" };

function intervalSlots(total: number, formatEntete: string | null | undefined, exercices: PlanExercice[]): number[][] {
  const all = Array.from({ length: total }, (_, i) => i);
  const n = exercices.length;
  if (n < 2) return exercices.map(() => all);
  // « 3×8 » + « 1×max » sur 4 intervalles : chacun sa tranche (un circuit s'écrit sans « N× »).
  const explicit = exercices.every((e) => /^\s*\d+\s*[×x]/.test(e.notation ?? ""));
  if (explicit && exercices.reduce((a, e) => a + e.sets, 0) === total) {
    let from = 0;
    return exercices.map((e) => all.slice(from, (from += e.sets)));
  }
  if (alternates(formatEntete) && total >= n) return exercices.map((_, i) => all.filter((r) => r % n === i));
  return exercices.map(() => all);
}

export function planBloc(formatEntete: string | null | undefined, exercices: PlanExercice[]): BlocPlan {
  const program = parseWodFormat(formatEntete);
  if (program.kind === "interval" || program.kind === "emom") {
    const { totalRounds: total, roundSeconds } = program;
    return { kind: "interval", total, roundSeconds, slots: intervalSlots(total, formatEntete, exercices) };
  }
  // Enchaînement à durées fixes (ON/OFF, paliers…) : son propre chrono, les mouvements se cochent un par un.
  if (program.kind === "segments") return { kind: "sequence" };
  const groups = restGroups(exercices.map((e) => ({ ...e, repos: e.repos })));
  if (groups.length === 1 && groups[0][0].sets > 1) {
    const restSeconds = parseRestSeconds(groups[0][0].repos) ?? (program.kind === "rest" ? program.restSeconds : null);
    return { kind: "sets", total: groups[0][0].sets, restSeconds };
  }
  return { kind: "sequence" };
}
