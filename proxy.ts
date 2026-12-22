import NextAuth from "next-auth"
import type { NextFetchEvent, NextRequest } from "next/server"

import { authConfig, SESSION_COOKIE } from "./auth.config"

const { auth } = NextAuth(authConfig)

/**
 * Route guard only: middleware reads the session, it never writes it.
 *
 * Auth.js re-signs the session cookie on every request it handles, from the
 * token it read when the request started. Next prefetches pages, so a slow one
 * could overwrite the newer cookie /api/auth/session had just saved, putting
 * the old token back and signing the cadet out. So nothing here waits on Google
 * (auth.config.ts has no `jwt` callback) and the session cookie is dropped from
 * the response. The SMS site does the same.
 */
export default async function proxy(request: NextRequest, event: NextFetchEvent) {
  const handle = auth as unknown as (request: NextRequest, event: NextFetchEvent) => Promise<Response>
  const response = await handle(request, event)

  const headers = new Headers()
  for (const [name, value] of response.headers) {
    if (name.toLowerCase() !== "set-cookie") headers.set(name, value)
  }
  for (const cookie of response.headers.getSetCookie()) {
    if (!cookie.startsWith(`${SESSION_COOKIE}=`)) headers.append("set-cookie", cookie)
  }
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers })
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
}
