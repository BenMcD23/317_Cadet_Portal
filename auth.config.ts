import type { NextAuthConfig } from "next-auth"
import Google from "next-auth/providers/google"
import Credentials from "next-auth/providers/credentials"

import { ALLOWED_DOMAIN, devSignInBuild, SESSION_DEAD, SESSION_EXPIRED } from "@/lib/config"
import { demoSignIn } from "@/lib/demo-api"

/** Accounts the dev sign-in can use. Must match the API's `_dev_fake_email`
 *  so the fake token resolves to the same account there: the cadet, SNCO and
 *  NCO are cadets in the dev seed (they have a /cadets/me record), staff is an
 *  adult. The cadet is an ordinary Cdt with no NCO role, named as seeded. */
export const DEV_USERS = {
  cadet: { email: "dev.cadet@317atc.co.uk", name: "Kian Ashworth" },
  snco: { email: "dev.snco@317atc.co.uk", name: "Dev SNCO" },
  nco: { email: "dev.nco@317atc.co.uk", name: "Dev NCO" },
  staff: { email: "ci.mcdonald@317atc.co.uk", name: "Dev Staff" },
} as const

export type DevRole = keyof typeof DEV_USERS

/** Dev sign-in needs the flag AND a build that allows it (`next dev` or the
 *  preview image), so a stray env var on a deployed build can't switch it on. */
export const devBypassEnabled = () => process.env.AUTH_DEV_BYPASS === "1" && devSignInBuild()

/** Named here so auth.ts and the middleware can't disagree on it. */
export const SESSION_COOKIE = "cadet.session-token"

export const authConfig: NextAuthConfig = {
  // Here rather than in auth.ts so middleware reads sessions on the same terms
  // the Node routes write them.
  cookies: {
    sessionToken: {
      name: SESSION_COOKIE,
      options: {
        httpOnly: true,
        sameSite: "lax" as const,
        path: "/",
        secure: process.env.NODE_ENV === "production",
      },
    },
    callbackUrl: {
      name: "cadet.callback-url",
      options: {
        httpOnly: true,
        sameSite: "lax" as const,
        path: "/",
        secure: process.env.NODE_ENV === "production",
      },
    },
    csrfToken: {
      name: "cadet.csrf-token",
      options: {
        httpOnly: true,
        sameSite: "lax" as const,
        path: "/",
        secure: process.env.NODE_ENV === "production",
      },
    },
    pkceCodeVerifier: {
      name: "cadet.pkce.code_verifier",
      options: {
        httpOnly: true,
        sameSite: "lax" as const,
        path: "/",
        secure: process.env.NODE_ENV === "production",
      },
    },
    state: {
      name: "cadet.state",
      options: {
        httpOnly: true,
        sameSite: "lax" as const,
        path: "/",
        secure: process.env.NODE_ENV === "production",
      },
    },
    nonce: {
      name: "cadet.nonce",
      options: {
        httpOnly: true,
        sameSite: "lax" as const,
        path: "/",
        secure: process.env.NODE_ENV === "production",
      },
    },
  },
  session: {
    maxAge: 30 * 24 * 60 * 60, // 30 days
  },
  providers: [
    Google({
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
      authorization: {
        params: {
          scope: "openid email profile",
          access_type: "offline",
          prompt: "consent",
        },
      },
    }),
    // Local preview only: the API accepts the matching dev-fake-token solely
    // when its own DEV_FAKE_AUTH=1 is set.
    ...(devBypassEnabled()
      ? [
          Credentials({
            credentials: { role: {}, person: {}, passcode: {} },
            authorize: async (c) => {
              // The demo: a clicked name, checked by the API (lib/demo-api.ts).
              if (c?.person) return demoSignIn(String(c.person), String(c.passcode ?? ""))
              const role = String(c?.role ?? "snco")
              return { id: role, ...(DEV_USERS[role as DevRole] ?? DEV_USERS.snco) }
            },
          }),
        ]
      : []),
  ],
  pages: {
    signIn: "/login",
    // Otherwise a refused or failed sign-in lands on Auth.js's own bare page.
    error: "/login",
  },
  callbacks: {
    // No `jwt` callback here on purpose: this is what middleware runs, and
    // middleware must not renew tokens. See proxy.ts.
    session({ session, token }) {
      session.id_token = token.id_token as string
      if (token.error) session.error = token.error as string
      return session
    },
    authorized({ auth, request: { nextUrl } }) {
      // A session Google won't renew any more counts as signed out: the login
      // page is where it gets fixed, so it must not bounce them away either.
      const expired = auth?.error === SESSION_DEAD
      const isLoggedIn = !!auth?.user && !expired
      const isLoginPage = nextUrl.pathname === "/login"
      const isUnauthorizedPage = nextUrl.pathname === "/unauthorized"

      if (isLoginPage) {
        if (isLoggedIn) return Response.redirect(new URL("/", nextUrl))
        return true
      }

      if (!isLoggedIn) {
        // Remember where they were going, so a cadet who scans a lesson's QR
        // while signed out is checked in after signing in, not dropped on the
        // dashboard.
        const login = new URL("/login", nextUrl)
        const target = nextUrl.pathname + nextUrl.search
        if (target !== "/") login.searchParams.set("callbackUrl", target)
        if (expired) login.searchParams.set("error", SESSION_EXPIRED)
        return Response.redirect(login)
      }
      if (isUnauthorizedPage) return true

      const email = (auth.user?.email ?? "").toLowerCase()
      if (!email.endsWith(`@${ALLOWED_DOMAIN.toLowerCase()}`)) {
        return Response.redirect(new URL("/unauthorized", nextUrl))
      }

      return true
    },
  },
}
