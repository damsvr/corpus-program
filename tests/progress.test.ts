import { describe, expect, it } from "vitest";
import {
  buildMovements,
  cardioAmount,
  cardioModality,
  estimate1RM,
  fmtSeconds,
  movementCategory,
  parseMmss,
  parsePeriod,
  pureLift,
  readSets,
  sessionRecords,
  streakWeeks,
  weeklySessions,
  type ExerciseLogRow,
} from "@/lib/progress";

const d = (s: string) => new Date(`${s}T10:00:00`);
const set = (kg: number | null, reps: number | null, done = true) => ({ kg, reps, done });

describe("catégories", () => {
  it("cardio d'après le début du nom, sans confondre les tirages", () => {
    expect(cardioModality("Row 2000 m — time trial")).toBe("Rameur");
    expect(cardioModality("Rameur facile")).toBe("Rameur");
    expect(cardioModality("Bike erg — accélérations")).toBe("Vélo");
    expect(cardioModality("Course")).toBe("Course");
    expect(cardioModality("Ring row")).toBeNull();
    expect(cardioModality("Rowing à plat tempo")).toBeNull();
    expect(cardioModality("KB gorilla row")).toBeNull();
  });
  it("gym par mots-clés, force dès qu'une charge est notée", () => {
    expect(movementCategory("Strict pull-up", false)).toBe("gym");
    expect(movementCategory("Toes-to-bar", false)).toBe("gym");
    expect(movementCategory("B1 — Back squat — tempo 3s", true)).toBe("force");
    expect(movementCategory("Gainage", false)).toBeNull();
  });
});

describe("calculs", () => {
  it("1RM estimé (Epley) borné à 10 reps", () => {
    expect(estimate1RM(100, 1)).toBe(100);
    expect(estimate1RM(100, 3)).toBe(110);
    expect(estimate1RM(100, 15)).toBe(100);
  });
  it("quantité cardio d'après la prescription", () => {
    expect(cardioAmount("500 m")).toEqual({ meters: 500, seconds: 0, cal: 0 });
    expect(cardioAmount("500m/round")).toMatchObject({ meters: 500 });
    expect(cardioAmount("2 km")).toMatchObject({ meters: 2000 });
    expect(cardioAmount("15 cal")).toMatchObject({ cal: 15 });
    expect(cardioAmount("30''")).toMatchObject({ seconds: 30, meters: 0 });
    expect(cardioAmount("4'")).toMatchObject({ seconds: 240 });
    expect(cardioAmount("2 min")).toMatchObject({ seconds: 120, meters: 0 });
  });
  it("lecture prudente du JSON des séries", () => {
    expect(readSets([{ kg: 80, reps: 5, done: true }, { kg: "x", reps: 0 }, null])).toEqual([
      set(80, 5),
      set(null, null, false),
      set(null, null, false),
    ]);
    expect(readSets("nope")).toEqual([]);
  });
  it("temps", () => {
    expect(fmtSeconds(465)).toBe("7:45");
    expect(fmtSeconds(3725)).toBe("1:02:05");
    expect(parseMmss("7:45")).toBe(465);
    expect(parseMmss("7:75")).toBeNull();
    expect(parsePeriod("1a")).toBe("1a");
    expect(parsePeriod("zz")).toBe("3m");
  });
});

describe("buildMovements", () => {
  const rows: ExerciseLogRow[] = [
    { date: d("2026-09-01"), sessionId: "s1", nom: "B1 — Back squat", notation: "5×3", sets: [set(90, 3), set(95, 3), set(100, 3, false)] },
    { date: d("2026-09-08"), sessionId: "s2", nom: "Back squat — tempo 3s", notation: "5×3", sets: [set(100, 3)] },
    { date: d("2026-09-08"), sessionId: "s2", nom: "Strict pull-up", notation: "4×6", sets: [set(null, 6), set(null, 8)] },
    { date: d("2026-09-15"), sessionId: "s3", nom: "Strict pull-up", notation: "4×6", sets: [set(null, 7)] },
    { date: d("2026-09-15"), sessionId: "s3", nom: "Row", notation: "4×500 m", sets: [set(null, null), set(null, null), set(null, null, false)] },
    { date: d("2026-09-15"), sessionId: "s3", nom: "HSPU (RX) / Pike push-up (scaled)", notation: "4×5", sets: [set(null, 5)] },
  ];
  const all = buildMovements(rows, d("2026-01-01"));

  it("force : meilleure série validée, records, variantes de nom fusionnées", () => {
    const sq = all.find((m) => m.key === "back squat");
    expect(sq?.category).toBe("force");
    expect(sq?.name).toBe("Back squat");
    if (sq?.category !== "force") throw new Error();
    expect(sq.points.map((p) => [p.kg, p.record])).toEqual([[95, false], [100, true]]);
    expect(sq.points[0].e1rm).toBe(104.5);
  });
  it("gym : max de reps sur une série, total", () => {
    const pu = all.find((m) => m.category === "gym");
    if (pu?.category !== "gym") throw new Error();
    expect(pu.points.map((p) => [p.maxReps, p.totalReps, p.record])).toEqual([[8, 14, false], [7, 7, false]]);
  });
  it("cardio : prescription × séries validées, groupé par modalité", () => {
    const row = all.find((m) => m.category === "cardio");
    expect(row?.name).toBe("Rameur");
    if (row?.category !== "cardio") throw new Error();
    expect(row.points[0].meters).toBe(1000);
  });
  it("ignore les mouvements RX / scaled et filtre la période en gardant les records", () => {
    expect(all.some((m) => m.name.startsWith("HSPU"))).toBe(false);
    const recent = buildMovements(rows, d("2026-09-05"));
    const sq = recent.find((m) => m.key === "back squat");
    if (sq?.category !== "force") throw new Error();
    expect(sq.points).toHaveLength(1);
    expect(sq.points[0].record).toBe(true);
  });
});

describe("régularité", () => {
  it("compte une séance par jour de programme et par date (modules Functional fusionnés)", () => {
    const weeks = weeklySessions(
      [
        { date: d("2026-11-02"), dayId: "a", durationMin: 20 },
        { date: d("2026-11-02"), dayId: "a", durationMin: 20 },
        { date: d("2026-11-04"), dayId: "b", durationMin: 60 },
        { date: d("2026-11-10"), dayId: "c", durationMin: 60 },
      ],
      d("2026-11-02"),
      d("2026-11-12"),
    );
    expect(weeks.map((w) => w.count)).toEqual([2, 1]);
  });
  it("série de semaines : la semaine en cours ne casse pas la série", () => {
    expect(streakWeeks([{ count: 3 }, { count: 4 }, { count: 3 }, { count: 1 }], 3)).toBe(3);
    expect(streakWeeks([{ count: 3 }, { count: 1 }, { count: 3 }, { count: 3 }], 3)).toBe(2);
  });
});

describe("records de séance", () => {
  const prs = { arracheKg: null, epauleJeteKg: 80, backSquatKg: 100, frontSquatKg: null, souleveDeTerreKg: 140, developpeCoucheKg: null, developpeMilitaireKg: 50, poidsDeCorpsKg: 75 };
  it("seuls les noms purs du lift comptent", () => {
    expect(pureLift("B1 — Back squat — 5×3")).toBe("backSquatKg");
    expect(pureLift("Clean & Jerk")).toBe("epauleJeteKg");
    expect(pureLift("Push press")).toBeNull();
    expect(pureLift("Sumo deadlift")).toBeNull();
  });
  it("propose les PR dépassés, jamais un PR vide", () => {
    const r = sessionRecords(
      [
        { nom: "Back squat", sets: [set(102.5, 2), set(110, 1, false)] },
        { nom: "Deadlift", sets: [set(140, 3)] },
        { nom: "Front squat", sets: [set(90, 3)] },
        { nom: "Push press", sets: [set(70, 3)] },
      ],
      prs,
    );
    expect(r).toEqual([{ field: "backSquatKg", label: "Back squat", kg: 102.5, previous: 100 }]);
  });
});
