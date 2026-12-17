import { describe, expect, it } from "vitest";
import { extractScoreHint, formatClock, headerMinutes, parseWodFormat, resolveBlocRounds, segmentAt } from "@/lib/wod-format";

describe("parseWodFormat — EMOM", () => {
  it("EMOM avec rounds explicites entre parenthèses", () => {
    expect(
      parseWodFormat(
        "EMOM 14' (14 rounds, alternée) — min impaire : complexe 2 hang power clean + 2 push press, min paire : D-ball bearhug carry",
      ),
    ).toEqual({ kind: "emom", totalSeconds: 840, roundSeconds: 60, totalRounds: 14 });
  });
});

describe("parseWodFormat — intervalles (Every X:XX)", () => {
  it("ordre « Every X:XX x N rounds »", () => {
    expect(
      parseWodFormat(
        "Every 3:30 x 4 rounds (14') — dans chaque fenêtre : 5 shoulder press + 10 deadlift + 12 box jump — le reste du temps = récupération — score = temps pour compléter chaque ronde",
      ),
    ).toEqual({ kind: "interval", roundSeconds: 210, totalRounds: 4, totalSeconds: 840 });
  });

  it("ordre « N rounds, Every X:XX »", () => {
    expect(parseWodFormat("4 rounds, Every 3:00 (12') — score = qualité d'exécution, pas la vitesse")).toEqual({
      kind: "interval",
      roundSeconds: 180,
      totalRounds: 4,
      totalSeconds: 720,
    });
  });

  it("Every 2:00 x 6 rounds (Functional)", () => {
    expect(
      parseWodFormat(
        "Every 2:00 x 6 rounds (12') — le reste du 2:00 = récupération, jamais de sprint ; rounds impairs = suitcase deadlift, rounds pairs = chop to lift",
      ),
    ).toEqual({ kind: "interval", roundSeconds: 120, totalRounds: 6, totalSeconds: 720 });
  });

  it("Every 1:30 x 8 rounds", () => {
    expect(
      parseWodFormat(
        "Every 1:30 x 8 rounds (12') — contraste tension/vitesse : rounds impairs = explosif, rounds pairs = isométrique/contrôle",
      ),
    ).toEqual({ kind: "interval", roundSeconds: 90, totalRounds: 8, totalSeconds: 720 });
  });
});

describe("parseWodFormat — AMRAP", () => {
  it("AMRAP simple", () => {
    expect(parseWodFormat("AMRAP 13' — score = rounds + reps")).toEqual({ kind: "amrap", totalSeconds: 780 });
  });

  it("AMRAP précédé d'un repos (Hybrid partie 2) : le repos est chronométré avant l'AMRAP", () => {
    expect(
      parseWodFormat("R 2' après la partie 1, puis AMRAP 12' — score = reps totales cumulées sur les deux AMRAP (≈27' au total)."),
    ).toMatchObject({ kind: "segments", segments: [{ seconds: 120, rest: true }, { seconds: 720, rest: false }] });
  });
});

describe("parseWodFormat — for time (avec ou sans cap)", () => {
  it("Chipper, for time, cap", () => {
    expect(
      parseWodFormat(
        "Chipper, for time, cap 40' — allure soutenable du début à la fin, jamais un sprint — score = temps total (ou distance/reps restantes si cap atteint)",
      ),
    ).toEqual({ kind: "fortime", capSeconds: 2400 });
  });

  it("Ladder for time, cap", () => {
    expect(
      parseWodFormat("Ladder for time, cap 14' — 4 paliers (3-6-9-12 reps), charge du sandbag croissante à chaque palier — score = temps total (DNF = 14')."),
    ).toEqual({ kind: "fortime", capSeconds: 840 });
  });

  it("Séquence ascendante (ladder), for time, cap", () => {
    expect(
      parseWodFormat("Séquence ascendante (ladder), for time, cap 10' — score = reps totales complétées avant la fin du temps"),
    ).toEqual({ kind: "fortime", capSeconds: 600 });
  });

  it("N rounds for time, cap", () => {
    expect(
      parseWodFormat("3 rounds for time, cap 40' — chipper répété, volume réduit par round — score = temps total (DNF = 40')."),
    ).toEqual({ kind: "fortime", capSeconds: 2400 });
  });

  it("For time, cap — préfixe simple", () => {
    expect(
      parseWodFormat("For time, cap 16' — 4 rounds : sled push lourd + KB swing explosif + sandbag squat — score = temps total ou rounds+reps si cap atteint."),
    ).toEqual({ kind: "fortime", capSeconds: 960 });
  });
});

describe("parseWodFormat — cas limites", () => {
  it("vide ou absent -> unknown", () => {
    expect(parseWodFormat(null)).toEqual({ kind: "unknown" });
    expect(parseWodFormat(undefined)).toEqual({ kind: "unknown" });
    expect(parseWodFormat("")).toEqual({ kind: "unknown" });
  });

  it("format non reconnu -> unknown (repli chronomètre)", () => {
    expect(parseWodFormat("Format libre, à l'appréciation du coach")).toEqual({ kind: "unknown" });
  });
});

describe("extractScoreHint", () => {
  it("extrait le texte après « score = »", () => {
    expect(extractScoreHint("AMRAP 13' — score = rounds + reps")).toBe("rounds + reps");
    expect(extractScoreHint("Chipper, for time, cap 40' - score = temps total")).toBe("temps total");
  });

  it("null si absent", () => {
    expect(extractScoreHint("EMOM 14' (14 rounds)")).toBeNull();
    expect(extractScoreHint(null)).toBeNull();
  });
});

describe("resolveBlocRounds", () => {
  it("bloc en rounds (« N rounds, Every X:XX ») -> totalRounds + repos = durée du round", () => {
    expect(resolveBlocRounds("4 rounds, Every 3:00 (12') — score = qualité d'exécution")).toEqual({
      totalRounds: 4,
      restSeconds: 180,
    });
  });

  it("bloc EMOM non-WOD -> totalRounds + repos = 60s", () => {
    expect(
      resolveBlocRounds(
        "EMOM 14' (14 rounds, alternée) — min impaire : complexe 2 hang power clean + 2 push press, min paire : D-ball bearhug carry",
      ),
    ).toEqual({ totalRounds: 14, restSeconds: 60 });
  });

  it("pas de structure en rounds (AMRAP, for time, absent, non reconnu) -> totalRounds 0", () => {
    expect(resolveBlocRounds("AMRAP 13' — score = rounds + reps")).toEqual({ totalRounds: 0, restSeconds: null });
    expect(resolveBlocRounds("For time, cap 16'")).toEqual({ totalRounds: 0, restSeconds: null });
    expect(resolveBlocRounds(null)).toEqual({ totalRounds: 0, restSeconds: null });
    expect(resolveBlocRounds("Format libre, à l'appréciation du coach")).toEqual({ totalRounds: 0, restSeconds: null });
  });
});

describe("formatClock", () => {
  it("formate en MM:SS, jamais négatif", () => {
    expect(formatClock(0)).toBe("00:00");
    expect(formatClock(65)).toBe("01:05");
    expect(formatClock(840)).toBe("14:00");
    expect(formatClock(-5)).toBe("00:00");
  });
});

describe("parseWodFormat — en-têtes réels des programmations", () => {
  const p = (f: string) => parseWodFormat(f);
  const temps = (f: string) => {
    const r = p(f);
    return r.kind === "segments" ? r.segments.map((s) => `${s.rest ? "r" : ""}${s.seconds}`).join(" ") : r.kind;
  };

  it("Every avec le signe ×, « rounds » facultatif, préambule", () => {
    expect(p("Every 2:00 × 4 rounds (8')")).toMatchObject({ kind: "interval", roundSeconds: 120, totalRounds: 4 });
    expect(p("Every 3:00 × 4 (12') — B1 → B2 → B3")).toMatchObject({ kind: "interval", roundSeconds: 180, totalRounds: 4 });
    expect(p("30'' d'installation, puis Every 1:00 × 4 rounds (4')")).toMatchObject({ kind: "interval", roundSeconds: 60, totalRounds: 4 });
    expect(p("Every 3:00 × 4 rounds, for time dans chaque round")).toMatchObject({ kind: "interval", totalRounds: 4 });
  });

  it("EMOM : durée annoncée ou détaillée", () => {
    expect(p("EMOM 28' (Every 1:00 × 28, 4 stations)")).toMatchObject({ kind: "emom", totalRounds: 28, roundSeconds: 60 });
    expect(p("EMOM 10' = 5 rounds de 2 minutes")).toMatchObject({ kind: "emom", totalSeconds: 600 });
  });

  it("ON / OFF et travail / repos", () => {
    expect(p("Intervalles 40'' ON / 20'' OFF × 15 (15')")).toMatchObject({ kind: "segments", totalSeconds: 880 });
    expect(temps("4 × (2:00 de travail / 1:00 de repos) (12')")).toBe("120 r60 120 r60 120 r60 120");
    expect(p("9 rounds, 30'' ON / 20'' OFF (≈7'30)")).toMatchObject({ kind: "segments", totalSeconds: 430 });
  });

  it("Tabatas enchaînés avec repos entre chaque", () => {
    expect(p("5 Tabatas enchaînés, 1' de repos entre chaque (24')")).toMatchObject({ kind: "segments", totalSeconds: 1390 });
    expect(p("Tabata double : 2 blocs Tabata de 4' (8 × 20'' ON / 10'' OFF), 2' de repos")).toMatchObject({ totalSeconds: 580 });
    expect(p("5 mini-Tabatas enchaînés, 30'' de transition entre chaque. Chaque = 4 × (20'' / 10'')")).toMatchObject({ totalSeconds: 670 });
  });

  it("AMRAP multiples et repos", () => {
    expect(temps("2 AMRAP de 6' à difficulté croissante, 2' de repos entre les deux")).toBe("360 r120 360");
    expect(temps("AMRAP dégressifs : AMRAP 7' → 1'30 de repos → AMRAP 5' → 1'30 de repos → AMRAP 3'")).toBe("420 r90 300 r90 180");
    expect(temps("12' au total — AMRAP 1 (0:00-5:00) : 8 step-ups. AMRAP 2 (6:00-12:00)")).toBe("300 r60 360");
    expect(p("Partie 1 : AMRAP 15' — 3 pull-ups. Transition 2'. Partie 2 : EMOM 16'")).toMatchObject({ totalSeconds: 33 * 60 });
  });

  it("fenêtres, stations, paliers, death by", () => {
    expect(temps("Fenêtres qui rétrécissent : 2:00 → 1:50 → 1:40")).toBe("120 110 100");
    expect(p("3 rounds de 5 stations × 1' (wall ball), 1' de repos après chaque round")).toMatchObject({ totalSeconds: 17 * 60 });
    expect(p("4 paliers de 8'30 (34')")).toMatchObject({ totalSeconds: 34 * 60 });
    expect(p("Death by plafonné, cap 15'")).toMatchObject({ totalSeconds: 900 });
  });

  it("paliers enchaînés avec flèches et passages", () => {
    expect(temps("Paliers continus au rameur : 2' en zone 2 → 1' à l'allure visée → 2 × 10'' plus vite (R 20'' facile)")).toBe("120 60 10 r20 10");
    expect(temps("Bike erg : 2' allure A → 1' allure B → 2 × (15'' allure D / 45'' Z1)")).toBe("120 60 15 45 15 45");
    expect(temps("1 passage continu de 3' (tenues longues puis respiration)")).toBe("180");
    expect(temps("2 passages lents (≈ 2'15 par passage) : 1 → 2 → 3")).toBe("135 135");
  });

  it("for time : cap avec secondes, repos imposé", () => {
    expect(p("For time, cap 11'30, en 2 vagues avec 1' de repos imposé")).toEqual({ kind: "fortime", capSeconds: 690, restSeconds: 60 });
    expect(p("3 rounds for time, 1:00 de repos imposé entre les rounds, cap 16'")).toMatchObject({ capSeconds: 960, restSeconds: 60 });
    expect(p("Time trial 2000 m, puis 5' de récupération active")).toMatchObject({ kind: "fortime", capSeconds: null, restSeconds: 300 });
  });

  it("repos seul entre les séries", () => {
    expect(p("Séries montantes, 3 paliers, R 45''")).toEqual({ kind: "rest", restSeconds: 45 });
    expect(p("Séries classiques : 4 × 3, repos 3'30 — score = charge")).toEqual({ kind: "rest", restSeconds: 210 });
    expect(p("4 × 1000 m, R 2'30 (repos passif)")).toEqual({ kind: "rest", restSeconds: 150 });
  });
});

describe("segmentAt / headerMinutes", () => {
  const s = [
    { seconds: 40, rest: false, label: "A" },
    { seconds: 20, rest: true, label: "Repos" },
  ];
  it("temps en cours et secondes restantes", () => {
    expect(segmentAt(s, 0)).toEqual({ index: 0, remaining: 40 });
    expect(segmentAt(s, 40)).toEqual({ index: 1, remaining: 20 });
    expect(segmentAt(s, 61)).toEqual({ index: 2, remaining: 0 });
  });
  it("durée annoncée en tête d'un échauffement", () => {
    expect(headerMinutes("3 parties enchaînées, 12' (hors des 60') : (a) 3 rounds")).toBe(12);
    expect(headerMinutes("4' : (a) 2 passages")).toBe(4);
    expect(headerMinutes("1 passage, tenue")).toBeNull();
  });
});
