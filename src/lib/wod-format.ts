/**
 * Interprète `format_entete` (texte libre écrit par l'agent) pour déterminer
 * quel type de chrono un bloc a besoin — EMOM / intervalles / AMRAP / for
 * time. Sert aux blocs WOD (chrono dédié, cf. wod-clock.tsx) mais aussi aux
 * blocs de travail non-WOD structurés en rounds ("4 rounds, Every 3:00",
 * "EMOM 14'"...) via `resolveBlocRounds`, pour dériver le nombre de séries
 * du bloc et la durée de repos automatique entre rounds.
 */

/** Un temps d'un protocole chronométré : travail ou repos, avec ce qu'il faut afficher. */
export type Segment = { seconds: number; rest: boolean; label: string };

export type WodProgram =
  | { kind: "emom"; totalSeconds: number; roundSeconds: number; totalRounds: number }
  | { kind: "interval"; totalSeconds: number; roundSeconds: number; totalRounds: number }
  | { kind: "amrap"; totalSeconds: number }
  | { kind: "fortime"; capSeconds: number | null; restSeconds?: number }
  /** Enchaînement de temps à durées fixes : Tabata, ON/OFF, AMRAP avec repos, paliers, death by… */
  | { kind: "segments"; totalSeconds: number; segments: Segment[]; summary: string }
  /** Pas de chrono de travail imposé, seulement un repos entre les séries ou les efforts. */
  | { kind: "rest"; restSeconds: number }
  | { kind: "unknown" };

// Durées telles que le coach les écrit : « 3:30 », « 30'' », « 2'30 », « 12' », « 5 min », « 45 s ».
const DUR = String.raw`(?:\d+:\d{2}|\d+''|\d+'\d{2}(?!\d)|\d+'|\d+\s?min(?:utes?)?(?![a-zà-ü])|\d+\s?s(?:ec)?(?![a-zà-ü]))`;

/** Durée en secondes d'un jeton reconnu par `DUR`. */
export function durationSeconds(token: string): number {
  const t = token.trim();
  let m = t.match(/^(\d+):(\d{2})$/) ?? t.match(/^(\d+)'(\d{2})$/);
  if (m) return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
  m = t.match(/^(\d+)''$/) ?? t.match(/^(\d+)\s?s(?:ec)?$/);
  if (m) return parseInt(m[1], 10);
  m = t.match(/^(\d+)'$/) ?? t.match(/^(\d+)\s?min(?:utes?)?$/);
  return m ? parseInt(m[1], 10) * 60 : 0;
}

/** Minuscules, apostrophes et guillemets typographiques ramenés à ' et ''. */
function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[’‘ʼ´′]/g, "'")
    .replace(/[″“”]/g, "''");
}

const re = (source: string, flags = "") => new RegExp(source.replaceAll("DUR", DUR), flags);
const clock = (s: number) => (s % 60 === 0 ? `${s / 60}'` : s < 60 ? `${s}''` : `${Math.floor(s / 60)}'${String(s % 60).padStart(2, "0")}`);
const cap1 = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

function segments(list: Segment[], summary: string): WodProgram {
  return { kind: "segments", segments: list, totalSeconds: list.reduce((a, s) => a + s.seconds, 0), summary };
}

/** « travail / repos » répété `rounds` fois, sans repos après le dernier. */
function onOff(rounds: number, work: number, rest: number, label: (i: number) => string): Segment[] {
  return Array.from({ length: rounds }, (_, i) => [
    { seconds: work, rest: false, label: label(i) },
    ...(rest && i < rounds - 1 ? [{ seconds: rest, rest: true, label: "Repos" }] : []),
  ]).flat();
}

function tabata(t: string): WodProgram | null {
  const count = t.match(/(\d+)\s*(?:mini-)?tabatas?\b/) ?? t.match(/(\d+)\s*blocs?\s*tabata/);
  if (!count && !/tabata double|^\s*tabata/.test(t)) return null;
  const blocks = count ? parseInt(count[1], 10) : /tabata double/.test(t) ? 2 : 1;
  const own = t.match(re(String.raw`(\d+)\s*[×x]\s*\(?\s*(DUR)\s*(?:on|de travail)?\s*/\s*(DUR)`));
  const rounds = own ? parseInt(own[1], 10) : 8;
  const work = own ? durationSeconds(own[2]) : 20;
  const rest = own ? durationSeconds(own[3]) : 10;
  const between = t.match(re(String.raw`(DUR) de (?:repos|transition|récupération)`));
  const pause = between ? durationSeconds(between[1]) : 60;
  const list = Array.from({ length: blocks }, (_, b) => [
    ...onOff(rounds, work, rest, (i) => (blocks > 1 ? `Tabata ${b + 1}/${blocks} · round ${i + 1}/${rounds}` : `Round ${i + 1} / ${rounds}`)),
    ...(b < blocks - 1 ? [{ seconds: pause, rest: true, label: `Repos avant le Tabata ${b + 2}` }] : []),
  ]).flat();
  return segments(list, `${blocks > 1 ? `${blocks} × ` : ""}Tabata ${rounds} × ${clock(work)} / ${clock(rest)}`);
}

/** AMRAP multiples (ou AMRAP + EMOM) séparés par des repos. */
function multiPhase(t: string): WodProgram | null {
  if (!/amrap/.test(t)) return null;
  const work = (seconds: number, label: string): Segment => ({ seconds, rest: false, label });
  const pause = (seconds: number): Segment => ({ seconds, rest: true, label: "Repos" });
  const chain = (list: Segment[]) => segments(list, list.filter((s) => !s.rest).map((s) => `AMRAP ${clock(s.seconds)}`).join(" + "));

  // « AMRAP 1 (0:00-5:00) … AMRAP 2 (7:00-12:00) » : les trous sont les repos.
  const ranges = [...t.matchAll(/amrap\s*\d?\s*\(\s*(\d+:\d{2})\s*[-–]\s*(\d+:\d{2})\s*\)/g)].map((m) => [durationSeconds(m[1]), durationSeconds(m[2])]);
  if (ranges.length >= 2) {
    return chain(
      ranges.flatMap(([from, to], i) => [
        ...(i > 0 && from > ranges[i - 1][1] ? [pause(from - ranges[i - 1][1])] : []),
        work(to - from, `AMRAP ${i + 1} / ${ranges.length}`),
      ]),
    );
  }
  // « 2 AMRAP de 6' …, 2' de repos entre les deux ».
  const same = t.match(re(String.raw`(\d+)\s*amraps?\s*de\s*(DUR)`));
  if (same && parseInt(same[1], 10) > 1) {
    const n = parseInt(same[1], 10);
    const rest = t.match(re(String.raw`(DUR) de repos`));
    return chain(
      Array.from({ length: n }, (_, i) => [
        work(durationSeconds(same[2]), `AMRAP ${i + 1} / ${n}`),
        ...(rest && i < n - 1 ? [pause(durationSeconds(rest[1]))] : []),
      ]).flat(),
    );
  }
  // « AMRAP 7' → 1'30 de repos → AMRAP 5' … », « R 2' après la partie 1, puis AMRAP 12' », « AMRAP 15' … Transition 2' … EMOM 16' ».
  const found = [...t.matchAll(re(String.raw`(amrap|emom)\s+(DUR)|(DUR) de repos|(?:transition|\br)\s+(DUR)`, "g"))];
  const list: Segment[] = [];
  let amraps = 0;
  for (const m of found) {
    if (m[1] === "amrap") {
      amraps += 1;
      list.push(work(durationSeconds(m[2]), `AMRAP ${clock(durationSeconds(m[2]))}`));
    } else if (m[1] === "emom") {
      const n = Math.round(durationSeconds(m[2]) / 60);
      for (let i = 0; i < n; i++) list.push(work(60, `EMOM · minute ${i + 1} / ${n}`));
    } else list.push(pause(durationSeconds(m[3] ?? m[4])));
  }
  if (amraps === 0 || list.length < 2) return null;
  const emom = list.filter((s) => s.label.startsWith("EMOM")).length;
  return segments(
    list,
    [...list.filter((s) => !s.rest && !s.label.startsWith("EMOM")).map((s) => s.label), ...(emom ? [`EMOM ${emom}'`] : [])].join(" + "),
  );
}

/** « 2' en zone 2 → 1' à l'allure visée → 2 × 10'' plus vite (R 20'') ». */
function arrowProtocol(t: string): WodProgram | null {
  if (!t.includes("→")) return null;
  const body = t.slice(t.lastIndexOf(" : ") >= 0 && t.lastIndexOf(" : ") < t.indexOf("→") ? t.lastIndexOf(" : ") + 3 : 0);
  const parts = body.split("→").map((p) => p.trim());
  const list: Segment[] = [];
  let timed = 0;
  for (const part of parts) {
    const head = part.match(re(String.raw`^(?:(\d+)\s*[×x]\s*\(?\s*)?(DUR)`));
    if (!head) continue;
    timed += 1;
    const times = head[1] ? parseInt(head[1], 10) : 1;
    const inner = part.match(re(String.raw`\(\s*((?:DUR)[^()]*?/[^()]*?)\)`));
    const rest = part.match(re(String.raw`\(\s*r\s*(DUR)`));
    const label = cap1(part.replace(re(String.raw`^(?:\d+\s*[×x]\s*\(?\s*)?(?:DUR)\s*(?:de |d')?`), "").replace(/\(.*$/, "").replace(/[).,;]+$/, "").trim()) || "Effort";
    for (let i = 0; i < times; i++) {
      const pieces = inner ? inner[1].split("/").map((x) => x.trim()) : null;
      if (pieces) {
        for (const piece of pieces) {
          const d = piece.match(re(String.raw`^(DUR)\s*(.*)$`));
          if (d) list.push({ seconds: durationSeconds(d[1]), rest: false, label: cap1(d[2].trim()) || "Effort" });
        }
      } else {
        list.push({ seconds: durationSeconds(head[2]), rest: false, label: times > 1 ? `${label} (${i + 1}/${times})` : label });
        if (rest && i < times - 1) list.push({ seconds: durationSeconds(rest[1]), rest: true, label: "Repos" });
      }
    }
  }
  if (timed < 2) return null;
  return segments(list, `${list.filter((s) => !s.rest).length} temps enchaînés`);
}

export function parseWodFormat(formatEntete: string | null | undefined): WodProgram {
  const full = normalize(formatEntete ?? "");
  if (!full) return { kind: "unknown" };
  // Ce qui suit « score = » décrit le résultat à noter, pas le chrono.
  const t = full.split(/(?:—|-)?\s*\bscore\b\s*(?:\(pour soi\)\s*)?=/)[0];

  // « Every 3:30 × 4 » (x ou ×, « rounds » facultatif) ou « 4 rounds, Every 3:00 ».
  const everyA = t.match(re(String.raw`every\s+(DUR)\s*[x×]\s*(\d+)`));
  const everyB = t.match(re(String.raw`(\d+)\s*rounds?,\s*every\s+(DUR)`));
  const every = everyA
    ? { roundSeconds: durationSeconds(everyA[1]), totalRounds: parseInt(everyA[2], 10) }
    : everyB
      ? { roundSeconds: durationSeconds(everyB[2]), totalRounds: parseInt(everyB[1], 10) }
      : null;

  if (/\bemom\b/.test(t) && !/amrap\s+\d/.test(t)) {
    const total = t.match(/emom[^\d(]{0,30}(\d+)\s*'(?!')/)?.[1];
    const explicit = t.match(/\((\d+)\s*rounds?/)?.[1];
    const minutes = total ? parseInt(total, 10) : explicit ? parseInt(explicit, 10) : null;
    if (every) return { kind: "emom", ...every, totalSeconds: every.roundSeconds * every.totalRounds };
    if (minutes) return { kind: "emom", totalSeconds: minutes * 60, roundSeconds: 60, totalRounds: explicit ? parseInt(explicit, 10) : minutes };
  }
  if (every) return { kind: "interval", ...every, totalSeconds: every.roundSeconds * every.totalRounds };

  const tab = tabata(t);
  if (tab) return tab;

  // Fenêtres qui rétrécissent : « 2:00 → 1:50 → 1:40 ».
  const windows = t.match(/(?:\d+:\d{2}\s*→\s*){2,}\d+:\d{2}/);
  if (windows) {
    const list = windows[0].split("→").map((w, i, all) => ({ seconds: durationSeconds(w.trim()), rest: false, label: `Fenêtre ${i + 1} / ${all.length}` }));
    return segments(list, `${list.length} fenêtres de ${windows[0].split("→")[0].trim()} à ${windows[0].split("→").at(-1)!.trim()}`);
  }

  if (/death by/.test(t)) {
    const cap = t.match(re(String.raw`(?:cap|plafonné à)\s*(DUR)`)) ?? t.match(re(String.raw`(DUR)\s*=`));
    const n = cap ? Math.round(durationSeconds(cap[1]) / 60) : 0;
    if (n > 0) return segments(Array.from({ length: n }, (_, i) => ({ seconds: 60, rest: false, label: `Minute ${i + 1}` })), `Death by · ${n} min maximum`);
  }

  // « 3 rounds de 5 stations × 1' …, 1' de repos après chaque round ».
  const stations = t.match(re(String.raw`(\d+)\s*rounds? de (\d+)\s*stations?\s*[×x]\s*(DUR)`));
  if (stations) {
    const [rounds, n, each] = [parseInt(stations[1], 10), parseInt(stations[2], 10), durationSeconds(stations[3])];
    const rest = t.match(re(String.raw`(DUR) de repos`));
    const list = Array.from({ length: rounds }, (_, r) => [
      ...Array.from({ length: n }, (_, k) => ({ seconds: each, rest: false, label: `Round ${r + 1}/${rounds} · station ${k + 1}/${n}` })),
      ...(rest && r < rounds - 1 ? [{ seconds: durationSeconds(rest[1]), rest: true, label: "Repos" }] : []),
    ]).flat();
    return segments(list, `${rounds} rounds de ${n} stations × ${clock(each)}`);
  }

  const paliers = t.match(re(String.raw`(\d+)\s*paliers? de (DUR)`));
  if (paliers) {
    const n = parseInt(paliers[1], 10);
    const each = durationSeconds(paliers[2]);
    return segments(Array.from({ length: n }, (_, i) => ({ seconds: each, rest: false, label: `Palier ${i + 1} / ${n}` })), `${n} paliers de ${clock(each)}`);
  }

  const multi = multiPhase(t);
  if (multi) return multi;
  const amrap = t.match(re(String.raw`amrap\s+(DUR)`));
  if (amrap) return { kind: "amrap", totalSeconds: durationSeconds(amrap[1]) };

  // « 40'' ON / 20'' OFF × 15 », « 4 × (2:00 de travail / 1:00 de repos) », « 9 rounds, 30'' ON / 20'' OFF ».
  const work = t.match(re(String.raw`(DUR)\s*(?:on|de travail)\s*/\s*(DUR)\s*(?:off|de repos)`));
  if (work) {
    const n = t.match(/(\d+)\s*[×x]\s*\(/) ?? t.match(/(?:off|repos)\)?\s*[×x]\s*(\d+)/) ?? t.match(/(\d+)\s*rounds/);
    if (n) {
      const rounds = parseInt(n[1], 10);
      const [on, off] = [durationSeconds(work[1]), durationSeconds(work[2])];
      return segments(onOff(rounds, on, off, (i) => `Travail ${i + 1} / ${rounds}`), `${rounds} × ${clock(on)} / ${clock(off)}`);
    }
  }

  const protocol = /for time|chipper|\bcap\b/.test(t) ? null : arrowProtocol(t);
  if (protocol) return protocol;

  // « 1 passage continu de 3' », « 2 passages lents (≈ 2'15 par passage) », « effort continu de 30' ».
  const passes = t.match(re(String.raw`(\d+)\s*passages?\s*(?:continus?|lents?)\s*(?:de\s+)?\(?\s*≈?\s*(DUR)`));
  if (passes) {
    const n = parseInt(passes[1], 10);
    const each = durationSeconds(passes[2]);
    return segments(
      Array.from({ length: n }, (_, i) => ({ seconds: each, rest: false, label: n > 1 ? `Passage ${i + 1} / ${n}` : "Passage continu" })),
      `${n > 1 ? `${n} passages de ` : "Passage de "}${clock(each)}`,
    );
  }
  const steady = t.match(re(String.raw`effort continu de\s*(DUR)`));
  if (steady) return segments([{ seconds: durationSeconds(steady[1]), rest: false, label: "Effort continu" }], `Effort continu ${clock(durationSeconds(steady[1]))}`);

  const restMatch =
    t.match(re(String.raw`(DUR) de (?:repos|marche|récupération)`)) ??
    t.match(re(String.raw`(?:\br|repos(?: de)?|séparées par)\s*(DUR)`)) ??
    t.match(re(String.raw`(?:transition de|puis)\s*(DUR)\s*(?:de récupération|en zone|\()`));
  const restSeconds = restMatch ? durationSeconds(restMatch[1]) : null;

  if (/for time|time trial|chipper|échelle|ladder|buy-?in|\bcap\b/.test(t)) {
    const cap = t.match(re(String.raw`cap\s*(?:de\s*)?(DUR)`));
    // Un cap « par sprint » ou une 2e partie chronométrée ne limite pas le chrono total.
    const partial = /par (?:sprint|effort)|partie 2/.test(t);
    const transition = t.match(re(String.raw`transition de\s*(DUR)`));
    const rest = transition ? durationSeconds(transition[1]) : restSeconds;
    return { kind: "fortime", capSeconds: cap && !partial ? durationSeconds(cap[1]) : null, ...(rest ? { restSeconds: rest } : {}) };
  }

  if (restSeconds) return { kind: "rest", restSeconds };
  return { kind: "unknown" };
}

/** « A / B en alternance » : un mouvement par round (minutes impaires / paires). */
export function alternates(formatEntete: string | null | undefined): boolean {
  return /\balternance\b|en rotation|(?:rounds?|min(?:utes?)?|intervalles?) impaire?s?|minutes? 1 et 3/.test(normalize(formatEntete ?? ""));
}

/** Temps en cours d'un enchaînement : son rang et les secondes qu'il lui reste ; `index` = longueur une fois terminé. */
export function segmentAt(segments: Segment[], elapsed: number): { index: number; remaining: number } {
  let start = 0;
  for (let index = 0; index < segments.length; index++) {
    const end = start + segments[index].seconds;
    if (elapsed < end) return { index, remaining: Math.ceil(end - elapsed) };
    start = end;
  }
  return { index: segments.length, remaining: 0 };
}

/** Durée totale annoncée en tête d'un échauffement (« … 12' (hors des 60') », « 4' : … ») quand le bloc n'a pas de durée. */
export function headerMinutes(formatEntete: string | null | undefined): number | null {
  const m = normalize(formatEntete ?? "").match(/^[^(:;]*?(\d+)\s*'(?!')/);
  return m ? parseInt(m[1], 10) : null;
}

/** "score = rounds + reps" -> "rounds + reps" (pour le placeholder de saisie). */
export function extractScoreHint(formatEntete: string | null | undefined): string | null {
  if (!formatEntete) return null;
  const m = formatEntete.match(/score\s*=\s*([^—-]+)/i);
  return m ? m[1].trim().replace(/\.$/, "") : null;
}

/**
 * Nombre de séries d'un bloc de travail (non-WOD) et repos automatique
 * entre chacune — dérivés de `format_entete` quand il décrit une structure
 * en rounds (EMOM / "N rounds, Every X:XX"). `totalRounds: 0` signale
 * l'absence de structure en rounds : l'appelant retombe sur le nombre de
 * séries propre à chaque exercice (notation "N×M").
 */
export function resolveBlocRounds(formatEntete: string | null | undefined): { totalRounds: number; restSeconds: number | null } {
  const program = parseWodFormat(formatEntete);
  if (program.kind === "interval" || program.kind === "emom") {
    return { totalRounds: program.totalRounds, restSeconds: program.roundSeconds };
  }
  return { totalRounds: 0, restSeconds: null };
}

export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const mm = String(Math.floor(s / 60)).padStart(2, "0");
  const ss = String(s % 60).padStart(2, "0");
  return `${mm}:${ss}`;
}
