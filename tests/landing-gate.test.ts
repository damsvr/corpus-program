import { describe, expect, it } from "vitest";
import { landingSource, socialFromReferer } from "@/lib/landing-gate";

describe("landingSource", () => {
  it("reconnaît les liens de bio et leurs variantes", () => {
    expect(landingSource({ src: "ig" })).toBe("instagram");
    expect(landingSource({ src: "ig-story" })).toBe("instagram");
    expect(landingSource({ src: "tt" })).toBe("tiktok");
    expect(landingSource({ utmSource: "instagram" })).toBe("instagram");
  });
  it("reconnaît le navigateur intégré via le Referer", () => {
    expect(socialFromReferer("https://l.instagram.com/?u=https%3A%2F%2Fx")).toBe("instagram");
    expect(socialFromReferer("https://www.tiktok.com/@ds.coach.online")).toBe("tiktok");
    expect(socialFromReferer("https://notinstagram.com/")).toBeNull();
    expect(socialFromReferer("pas une url")).toBeNull();
  });
  it("ouvre la landing au lien de partage", () => {
    expect(landingSource({ src: "partage" })).toBe("partage");
  });
  it("garde l'accès grâce au cookie", () => {
    expect(landingSource({ cookie: "instagram" })).toBe("instagram");
  });
  it("renvoie les autres visiteurs vers la connexion", () => {
    expect(landingSource({})).toBeNull();
    expect(landingSource({ src: "tyrun" })).toBeNull();
    expect(landingSource({ src: "box-liege", referer: "https://www.google.com/" })).toBeNull();
  });
});
