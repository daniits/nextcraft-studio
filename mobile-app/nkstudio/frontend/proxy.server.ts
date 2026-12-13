/**
 * Guards the studio admin pages with Auth.js. No session → /admin/login.
 * API routes check the session themselves (requireStudio), so they're not matched here.
 * (Named *.server.ts so the static Android app build, which has no server, skips it.)
 */
import NextAuth from "next-auth";
import { NextResponse } from "next/server";
import authConfig from "./auth.config";

const { auth } = NextAuth(authConfig);

const AUTH_PAGES = new Set(["/admin/login", "/admin/register"]);

export const proxy = auth((req) => {
  const { pathname, search } = req.nextUrl;
  const signedIn = Boolean(req.auth?.user?.studioId);

  if (AUTH_PAGES.has(pathname)) {
    return signedIn ? NextResponse.redirect(new URL("/admin", req.url)) : NextResponse.next();
  }

  if (!signedIn) {
    const login = new URL("/admin/login", req.url);
    login.searchParams.set("next", pathname + search);
    return NextResponse.redirect(login);
  }

  const res = NextResponse.next();
  res.headers.set("Cache-Control", "private, no-store");
  res.headers.set("X-Robots-Tag", "noindex, nofollow");
  return res;
});

export const config = {
  matcher: ["/admin", "/admin/:path*"],
};
