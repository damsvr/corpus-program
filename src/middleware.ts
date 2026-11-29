import { NextResponse, type NextRequest } from "next/server";
import { landingSource, SOCIAL_COOKIE, SOCIAL_COOKIE_MAX_AGE } from "@/lib/landing-gate";

/** Landing réservée aux visiteurs d'Instagram et TikTok (cf. src/lib/landing-gate.ts). */
export function middleware(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  const source = landingSource({
    src: searchParams.get("src"),
    utmSource: searchParams.get("utm_source"),
    referer: req.headers.get("referer"),
    cookie: req.cookies.get(SOCIAL_COOKIE)?.value,
  });
  if (!source) return NextResponse.redirect(new URL("/login", req.url));
  const res = NextResponse.next();
  if (req.cookies.get(SOCIAL_COOKIE)?.value !== source) {
    res.cookies.set(SOCIAL_COOKIE, source, { maxAge: SOCIAL_COOKIE_MAX_AGE, httpOnly: true, sameSite: "lax", path: "/" });
  }
  return res;
}

export const config = { matcher: ["/"] };
