// @vitest-environment jsdom
import { screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

const router = { push: vi.fn(), replace: vi.fn(), back: vi.fn() }
vi.mock("next/navigation", () => ({ useRouter: () => router }))
vi.mock("@/lib/reference", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/reference")>()),
  useReference: () => ({
    badgeCategories: [{ id: "first-aid", name: "First Aid", levels: ["Basic"], prefix: "First Aid" }],
    gainedWhereOptions: [],
    categoriesWithoutGainedWhere: new Set<string>(),
  }),
}))

import BadgeOrderPage from "@/app/badge-order/page"
import { renderWithQuery } from "@/tests/render-with-query"

beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  )
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response("{}", { status: 404 }))
  )
})

describe("Order Badges", () => {
  it("names the badge type picker, so a screen reader says what the dropdown is for", () => {
    renderWithQuery(<BadgeOrderPage />)
    expect(screen.getByRole("group", { name: "Badges needed" })).toBeInTheDocument()
    expect(screen.getByRole("combobox", { name: "Badge type" })).toBeInTheDocument()
  })

  it("shows the picker straight away rather than folded behind a toggle", () => {
    renderWithQuery(<BadgeOrderPage />)
    expect(screen.queryByRole("button", { name: /badges needed/i })).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Add badge to order" })).toBeDisabled()
  })

  it("has nothing to send until a badge is added", () => {
    renderWithQuery(<BadgeOrderPage />)
    expect(screen.queryByRole("button", { name: "Send order to stores" })).not.toBeInTheDocument()
  })
})
