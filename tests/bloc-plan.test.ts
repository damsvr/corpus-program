import { describe, expect, it } from "vitest";
import { planBloc } from "@/lib/bloc-plan";

const ex = (sets: number, repos: string | null = null) => ({ sets, repos });

describe("planBloc", () => {
  it("« N rounds, Every X:XX » -> interval, tous mouvements à chaque round", () => {
    expect(planBloc("4 rounds, Every 3:00 (12') — score = qualité d'exécution", [ex(1), ex(1), ex(1)])).toEqual({
      kind: "interval",
      total: 4,
      roundSeconds: 180,
      slots: [[0, 1, 2, 3], [0, 1, 2, 3], [0, 1, 2, 3]],
    });
  });

  it("EMOM non-WOD -> interval 60 s", () => {
    expect(planBloc("EMOM 14' (14 rounds, alternée)", [ex(1), ex(1)])).toMatchObject({ kind: "interval", total: 14, roundSeconds: 60 });
  });

  it("un mouvement 5×5 avec repos -> sets", () => {
    expect(planBloc(null, [ex(5, "R 2'")])).toEqual({ kind: "sets", total: 5, restSeconds: 120 });
  });

  it("squat + hollow hold en superset -> un seul enchaînement de 5 séries", () => {
    expect(planBloc(null, [ex(5, "R 2'"), ex(5, "en superset avec le squat")])).toEqual({
      kind: "sets",
      total: 5,
      restSeconds: 120,
    });
  });

  it("séries sans repos -> sets sans repos automatique", () => {
    expect(planBloc(null, [ex(3)])).toEqual({ kind: "sets", total: 3, restSeconds: null });
  });

  it("mouvements indépendants (montée en charge, séries mixtes) -> sequence", () => {
    expect(planBloc(null, [ex(1), ex(1), ex(1, "R 60''")])).toEqual({ kind: "sequence" });
    expect(planBloc(null, [ex(3, "R 60''"), ex(1, "R 90''"), ex(3, "R 90''"), ex(2, "R 60''")])).toEqual({ kind: "sequence" });
  });

  it("un seul mouvement à une série -> sequence", () => {
    expect(planBloc(null, [ex(1)])).toEqual({ kind: "sequence" });
  });

  it("alternance -> un round sur deux pour chaque mouvement", () => {
    expect(planBloc("Every 2:00 × 4 rounds (8') — alternance", [ex(1), ex(1)])).toMatchObject({ slots: [[0, 2], [1, 3]] });
  });

  it("« 3×8 » puis « 1×max » sur 4 intervalles -> chacun sa tranche ; un circuit reste un circuit", () => {
    const n = (notation: string, sets: number) => ({ sets, repos: null, notation });
    expect(planBloc("Every 3:30 × 4 (14')", [n("3×8", 3), n("1×max", 1)])).toMatchObject({ slots: [[0, 1, 2], [3]] });
    expect(planBloc("3 rounds, Every 1:20 (4')", [n("6", 1), n("2 × 10 m", 2), n("10", 1)])).toMatchObject({
      slots: [[0, 1, 2], [0, 1, 2], [0, 1, 2]],
    });
  });

  it("ON / OFF -> mouvements cochés un par un, sous le chrono du bloc", () => {
    expect(planBloc("9 rounds, 30'' ON / 20'' OFF", [ex(3), ex(3)])).toEqual({ kind: "sequence" });
  });

  it("repos annoncé dans l'en-tête quand les mouvements n'en donnent pas", () => {
    expect(planBloc("Séries montantes, R 45''", [ex(3)])).toEqual({ kind: "sets", total: 3, restSeconds: 45 });
  });
});
