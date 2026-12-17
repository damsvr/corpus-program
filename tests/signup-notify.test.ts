import { describe, expect, it } from "vitest";
import { signupRow } from "@/lib/signup-notify";

const base = { createdAt: new Date("2026-12-03T10:00:00Z"), name: " Léa ", email: "lea@example.test", role: "ATHLETE", marketingOptIn: false };

describe("signupRow", () => {
  it("inscription directe : profil à choisir, recontact refusé par défaut", () => {
    expect(signupRow({ ...base, profileLabel: null, accessLabel: null })).toEqual({
      date: "2026-12-03T10:00:00.000Z",
      nom: "Léa",
      email: "lea@example.test",
      profil: "à choisir (quiz)",
      source: "Inscription directe",
      recontact: "non",
      role: "Athlète",
    });
  });
  it("lien d'accès : profil du lien et accord de recontact", () => {
    const r = signupRow({ ...base, marketingOptIn: true, profileLabel: "Hybrid", accessLabel: "Préparation TyRun" });
    expect(r).toMatchObject({ profil: "Hybrid", source: "Lien d'accès : Préparation TyRun", recontact: "oui" });
  });
  it("provenance réseau social affichée, « lien-gratuit » ignoré", () => {
    expect(signupRow({ ...base, profileLabel: "Hybrid", accessLabel: null, origin: "instagram" }).source).toBe("Inscription directe (Instagram)");
    expect(signupRow({ ...base, profileLabel: null, accessLabel: null, origin: "newsletter" }).source).toBe("Inscription directe (newsletter)");
    expect(signupRow({ ...base, profileLabel: "Hybrid", accessLabel: "TyRun", origin: "lien-gratuit" }).source).toBe("Lien d'accès : TyRun");
  });
});
