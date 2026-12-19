import { describe, expect, it } from "vitest";
import { DEFAULT_EBOOK, downloadName, getEbook, normalizeEmail } from "@/lib/ebooks";

describe("ebooks", () => {
  it("trouve l'ebook par défaut et refuse un slug inconnu", () => {
    expect(getEbook(DEFAULT_EBOOK)?.promoCode).toBe("EBOOK50");
    expect(getEbook("inconnu")).toBeNull();
    expect(getEbook(null)).toBeNull();
  });
  it("normalise l'e-mail pour éviter les doublons", () => {
    expect(normalizeEmail("  Damien@Exemple.BE ")).toBe("damien@exemple.be");
  });
  it("propose un nom de fichier lisible", () => {
    expect(downloadName(getEbook(DEFAULT_EBOOK)!)).toBe("DS-Coaching-20-minutes-chrono.pdf");
  });
});
