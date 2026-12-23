// @vitest-environment jsdom
import { render } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const session = vi.hoisted(() => ({ current: { data: null as unknown } }))
vi.mock("next-auth/react", () => ({ useSession: () => session.current }))

import { SessionGuard } from "@/components/session-guard"

const assign = vi.fn()
function open(pathname: string, search: string, error?: string) {
  vi.stubGlobal("location", { pathname, search, assign })
  session.current = { data: { user: {}, error } }
  render(<SessionGuard />)
}

beforeEach(() => void assign.mockReset())
afterEach(() => vi.unstubAllGlobals())

describe("SessionGuard", () => {
  it("sends a dead session to sign in and back to the same page", () => {
    open("/my-orders", "?x=1", "RefreshTokenMissing")
    expect(assign).toHaveBeenCalledWith("/login?callbackUrl=%2Fmy-orders%3Fx%3D1&error=SessionExpired")
  })

  it("leaves a working session, a blip and the login page alone", () => {
    open("/my-orders", "")
    open("/my-orders", "", "RefreshAccessTokenError")
    open("/login", "?error=SessionExpired", "RefreshTokenMissing")
    expect(assign).not.toHaveBeenCalled()
  })
})
