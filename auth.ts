import NextAuth from "next-auth"
import { authConfig, DEV_USERS, type DevRole } from "./auth.config"
import { ALLOWED_DOMAIN, SESSION_DEAD } from "@/lib/config"

/** The `exp` claim of a Google id_token, or 0 if it can't be read. The id_token
 *  is the credential the API checks, so its expiry — not the access token's
 *  `expires_in`, which Google may omit — decides when the session is stale. */
function idTokenExp(idToken: string | undefined): number {
  try {
    const payload = JSON.parse(Buffer.from((idToken ?? "").split(".")[1], "base64url").toString())
    return typeof payload.exp === "number" ? payload.exp : 0
  } catch {
    return 0
  }
}

// The API allows 60s of clock skew, so a token is still worth sending until
// this close to its own expiry.
const ID_TOKEN_GRACE_S = 60

// Renew with this much life left.
const REFRESH_MARGIN_S = 300

// How long one renewal, finished or failed, answers for everyone holding the
// same refresh token before Google is asked again.
const REUSE_S = 30

type FreshTokens = { id_token: string; expires_at: number; refresh_token: string }

/** The refresh token itself is no good any more: only signing in again helps. */
class RefreshGrantDeadError extends Error {}

async function requestTokens(refreshToken: string, currentIdToken?: string): Promise<FreshTokens> {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      grant_type: "refresh_token",
      refresh_token: refreshToken,
    }),
    signal: AbortSignal.timeout(8000),
  })
  if (!res.ok) {
    const detail = await res.text().catch(() => "")
    const message = `Token refresh failed: ${res.status} ${detail}`
    throw detail.includes("invalid_grant") ? new RefreshGrantDeadError(message) : new Error(message)
  }
  const refreshed = await res.json()
  const idToken: string | undefined = refreshed.id_token ?? currentIdToken
  const expiresAt = idTokenExp(idToken)
  if (!idToken || expiresAt < Date.now() / 1000 + ID_TOKEN_GRACE_S) {
    throw new Error("Token refresh produced a stale id_token")
  }
  return { id_token: idToken, expires_at: expiresAt, refresh_token: refreshed.refresh_token ?? refreshToken }
}

/**
 * Renewals already asked for, keyed by the refresh token that started them. A
 * route handler can't save the renewed cookie, so every API call a page makes
 * runs the jwt callback again; without this each one asked Google separately.
 */
const renewals = new Map<string, { promise: Promise<FreshTokens>; reuseUntil: number }>()

function renewTokens(refreshToken: string, currentIdToken?: string): Promise<FreshTokens> {
  const now = Math.floor(Date.now() / 1000)
  for (const [key, value] of renewals) if (now >= value.reuseUntil) renewals.delete(key)
  const existing = renewals.get(refreshToken)
  if (existing) return existing.promise

  const entry = { promise: requestTokens(refreshToken, currentIdToken), reuseUntil: now + REUSE_S }
  renewals.set(refreshToken, entry)
  entry.promise.then(
    // Good until it's the one going stale.
    (fresh) => (entry.reuseUntil = Math.max(entry.reuseUntil, fresh.expires_at - REFRESH_MARGIN_S)),
    () => {}
  )
  return entry.promise
}

export const { handlers, signIn, signOut, auth } = NextAuth({
  ...authConfig,
  callbacks: {
    ...authConfig.callbacks,
    async jwt({ token, account, user }) {
      // Dev sign-in (see auth.config.ts): no Google behind it, so no refresh.
      if (account?.provider === "credentials") {
        const role =
          (Object.keys(DEV_USERS) as DevRole[]).find((r) => DEV_USERS[r].email === user?.email) ?? "snco"
        return {
          ...token,
          // The demo's named sign-in (lib/demo-api.ts) brings its own token.
          id_token: user?.demo_token ?? `dev-fake-token:${role}`,
          expires_at: Math.floor(Date.now() / 1000) + 366 * 24 * 60 * 60,
          error: undefined,
        }
      }
      // Initial sign-in. The access token is never sent anywhere, so it isn't
      // kept: it only bloats the cookie towards the size where Auth.js splits
      // it into chunks, and stale chunks then break the session.
      if (account) {
        return {
          ...token,
          id_token: account.id_token,
          refresh_token: account.refresh_token ?? token.refresh_token,
          expires_at: idTokenExp(account.id_token) || account.expires_at,
          error: undefined,
        }
      }

      // Token still valid — return as-is
      const now = Math.floor(Date.now() / 1000)
      if (((token.expires_at as number) ?? 0) > now + REFRESH_MARGIN_S) return token

      // Still inside the id_token's real life: a failed renewal costs nothing
      // yet, so `error` is only raised once the session can't be used any more.
      // SESSION_DEAD sends the cadet to sign in again; the other is a blip at
      // Google that the next request may clear, so it leaves them where they are.
      const stillUsable = ((token.expires_at as number) ?? 0) > now + ID_TOKEN_GRACE_S

      // No refresh token — cannot renew
      if (!token.refresh_token) return stillUsable ? token : { ...token, error: SESSION_DEAD }

      // Attempt refresh
      try {
        const fresh = await renewTokens(token.refresh_token as string, token.id_token as string)
        return { ...token, ...fresh, error: undefined }
      } catch (e) {
        console.error("[jwt] Token refresh failed:", e)
        // Google has revoked it, so stop asking; what's left of the id_token
        // still works until it runs out.
        if (e instanceof RefreshGrantDeadError) {
          const spent = { ...token, refresh_token: undefined }
          return stillUsable ? spent : { ...spent, error: SESSION_DEAD }
        }
        return stillUsable ? token : { ...token, error: "RefreshAccessTokenError" }
      }
    },
    async signIn({ user, account }) {
      if (account?.provider === "credentials") return true // dev sign-in only
      const email = (user.email ?? "").toLowerCase()
      return email.endsWith(`@${ALLOWED_DOMAIN.toLowerCase()}`)
    },
  },
})
