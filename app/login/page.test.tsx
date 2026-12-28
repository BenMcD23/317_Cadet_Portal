// @vitest-environment jsdom
import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import LoginPage from "@/app/login/page"
import { renderWithQuery } from "@/tests/render-with-query"

const auth = vi.hoisted(() => ({ signIn: vi.fn() }))
vi.mock("next-auth/react", () => auth)
const search = vi.hoisted(() => ({ value: "" }))
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(search.value) }))

// Not the demo, which has its own sign-in (components/demo/demo.test.tsx).
beforeEach(() => vi.stubGlobal("fetch", async () => Response.json({ demo: false })))

async function signInFrom(query: string) {
  search.value = query
  const user = userEvent.setup()
  renderWithQuery(<LoginPage />)
  await user.click(await screen.findByRole("button", { name: "Continue with Google" }))
  return auth.signIn.mock.calls.at(-1)
}

describe("login page", () => {
  it("returns a cadet to the lesson QR they scanned", async () => {
    expect(await signInFrom("?callbackUrl=%2Flesson%2Fabc123")).toEqual([
      "google",
      { redirectTo: "/lesson/abc123" },
    ])
  })

  it("goes to the dashboard with no callback, or one that points off the site", async () => {
    expect(await signInFrom("")).toEqual(["google", { redirectTo: "/" }])
  })

  it("never follows a callback to another site", async () => {
    expect(await signInFrom("?callbackUrl=https%3A%2F%2Fevil.example")).toEqual([
      "google",
      { redirectTo: "/" },
    ])
  })

  it.each([
    ["SessionExpired", "You've been signed out"],
    ["AccessDenied", "Wrong Google account"],
    ["Configuration", "Sign-in didn't finish"],
  ])("explains a sign-in that ended in %s", (code, title) => {
    search.value = `?error=${code}`
    renderWithQuery(<LoginPage />)
    expect(screen.getByRole("alert")).toHaveTextContent(title)
  })

  it("says nothing when nothing has gone wrong", () => {
    search.value = ""
    renderWithQuery(<LoginPage />)
    expect(screen.queryByRole("alert")).toBeNull()
  })
})
