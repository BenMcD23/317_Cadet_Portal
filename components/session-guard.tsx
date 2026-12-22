"use client"

import { useEffect } from "react"
import { useSession } from "next-auth/react"

import { SESSION_DEAD, SESSION_EXPIRED } from "@/lib/config"

/**
 * Sends a cadet whose session can't be renewed to sign in again, and back to
 * the page they were on. Middleware does the same on the next page load, but a
 * page already open would just sit there with every request refused.
 */
export function SessionGuard() {
  const { data: session } = useSession()
  const dead = session?.error === SESSION_DEAD

  useEffect(() => {
    const { pathname, search } = window.location
    if (!dead || pathname === "/login") return
    const login = new URLSearchParams({ callbackUrl: pathname + search, error: SESSION_EXPIRED })
    // A full load, so middleware reads the cookie the session check just saved.
    window.location.assign(`/login?${login}`)
  }, [dead])

  return null
}
