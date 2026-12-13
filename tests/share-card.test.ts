import { describe, expect, it } from "vitest";
import { cleanComment, COMMENT_MAX, RATING_SCALE, SHARE_TARGETS } from "@/lib/share-card";
import { fitSize, wrapLines } from "@/lib/share-render";

describe("carte de partage", () => {
  it("commentaire : espaces normalisés et coupé sans casser un emoji", () => {
    expect(cleanComment("  Grosse   séance\n\nmerci coach  ")).toBe("Grosse séance merci coach");
    const long = "💪".repeat(COMMENT_MAX + 10);
    const out = cleanComment(long);
    expect(Array.from(out)).toHaveLength(COMMENT_MAX);
    expect(out).toBe("💪".repeat(COMMENT_MAX));
  });

  it("retour à la ligne, y compris pour un mot plus large que la carte", () => {
    const measure = (t: string) => Array.from(t).length;
    expect(wrapLines("grosse séance merci coach", 13, measure)).toEqual(["grosse séance", "merci coach"]);
    expect(wrapLines("ok abcdefghij", 4, measure)).toEqual(["ok", "abcd", "efgh", "ij"]);
  });

  it("un titre trop large est réduit (« HALTÉROPHILIE » dépassait)", () => {
    expect(fitSize(170, 900, 912)).toBe(170);
    expect(fitSize(170, 1200, 900)).toBe(127);
  });
});

describe("jauges intensité / satisfaction", () => {
  it("5 libellés par jauge, extrêmes conformes", () => {
    expect(RATING_SCALE.intensity.levels[0]).toBe("Facile");
    expect(RATING_SCALE.intensity.levels[4]).toBe("Très intense");
    expect(RATING_SCALE.satisfaction.levels[4]).toContain("PR");
  });
});

describe("réseaux proposés", () => {
  it("chaque réseau a une page web de repli", () => {
    for (const t of SHARE_TARGETS) expect(t.webUrl("")).toMatch(/^https:\/\//);
  });
  it("le texte est encodé dans l'URL quand le réseau l'accepte", () => {
    const x = SHARE_TARGETS.find((t) => t.id === "x")!;
    expect(x.webUrl("Séance & PR")).toBe("https://x.com/compose/post?text=S%C3%A9ance%20%26%20PR");
  });
});
