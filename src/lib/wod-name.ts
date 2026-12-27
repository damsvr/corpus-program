// Nom affiché d'un WOD. Règle du coach : « WOD » (« WOD 1 », « WOD 2 ») et rien d'autre,
// sauf pour un benchmark reconnu ou sa variante. Module pur.

/** Seuls WODs qui gardent un nom. « Jack » est absent : il confondrait avec « jumping jack ». */
const BENCHMARKS = [
  // The Girls
  "AMANDA", "ANGIE", "ANNIE", "BARBARA", "CHELSEA", "CINDY", "DIANE", "ELIZABETH", "EVA", "FRAN", "GRACE",
  "HELEN", "ISABEL", "JACKIE", "KAREN", "KELLY", "LINDA", "LYNNE", "MARY", "NANCY", "NICOLE",
  // Hero WODs
  "BADGER", "BARRAZA", "BRUCK", "DANIEL", "DT", "GALLANT", "GRIFF", "HOLLEYMAN", "JASON", "JERRY", "JOSH", "JT",
  "MICHAEL", "MURPH", "NATE", "NUTTS", "RANDY", "WHITTEN",
  // Autres repères
  "FIGHT GONE BAD", "FILTHY FIFTY", "HOPE", "TABATA SOMETHING ELSE", "TABATA THIS",
];

const plain = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toUpperCase();
const MODIFIED = /VARIANTE|ADAPTE|VERSION (?!ORIGINALE)|VAGUES|EN INTERVALLES|SCALED|MINI-/;

export function wodName(nom: string): string {
  const number = nom.match(/^\s*WOD\s*(\d+)\b/i)?.[1];
  const head = number ? `WOD ${number}` : "WOD";
  // Les parenthèses détaillent les mouvements : elles ne désignent pas un benchmark.
  const title = plain(nom.replace(/\([^)]*\)/g, " "));
  const benchmark = BENCHMARKS.find((b) => new RegExp(`(?<![A-Z-])${b}(?![A-Z-])`).test(title));
  if (!benchmark) return head;
  return `${head} — ${benchmark}${MODIFIED.test(plain(nom)) ? " (VARIANTE)" : ""}`;
}
