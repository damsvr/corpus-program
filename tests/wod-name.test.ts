import { describe, expect, it } from "vitest";
import { wodName } from "@/lib/wod-name";

describe("wodName", () => {
  it("un WOD ordinaire n'a pas de nom", () => {
    for (const n of ["WOD", "WOD — CORPUS GAMES-B ADAPTÉ", "WOD — CORPUS 130618 (FRONT SQUAT + GHD SIT-UP)", "WOD DU COACH — 40-30-20-10", "WOD — 2E PARTIE : CORPUS CHIPPER", "WOD — CORPUS CHIPPER RAMEUR / 2PM"]) {
      expect(wodName(n)).toBe("WOD");
    }
    expect(wodName("WOD — CORPUS JUMPING JACK (ELIZABETH)")).toBe("WOD");
  });

  it("deux WODs le même jour gardent leur numéro", () => {
    expect(wodName("WOD 2 — CORPUS CHIPPER BIKE ERG")).toBe("WOD 2");
  });

  it("un benchmark ou sa variante garde son nom", () => {
    expect(wodName("WOD — CORPUS 130814 HELEN, VERSION ORIGINALE")).toBe("WOD — HELEN");
    expect(wodName("WOD — CORPUS ELIZABETH EN DEUX VAGUES (HANG POWER CLEAN)")).toBe("WOD — ELIZABETH (VARIANTE)");
    expect(wodName("WOD — FIGHT GONE BAD ADAPTÉ")).toBe("WOD — FIGHT GONE BAD (VARIANTE)");
    expect(wodName("WOD — CORPUS TABATA SOMETHING ELSE, VERSION ENDURANCE")).toBe("WOD — TABATA SOMETHING ELSE (VARIANTE)");
  });

  it("appliquée deux fois, ne change plus rien", () => {
    for (const n of ["WOD", "WOD 1", "WOD — GALLANT", "WOD — KELLY (VARIANTE)", "WOD 2 — TABATA THIS (VARIANTE)"]) {
      expect(wodName(n)).toBe(n);
    }
  });
});
