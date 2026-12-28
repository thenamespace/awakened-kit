import { assert, expect, it } from "@effect/vitest"
import { page } from "vitest/browser"

import { put } from "./site.ts"

// `vitest.config.ts` runs this file in a browser with WebGPU turned off.
it("tells somebody whose browser has no WebGPU, before they connect a wallet", async () => {
  using site = put({ account: null, actions: { connect: () => undefined, awaken: async () => ({}) } })
  const failed = site.told("failed")

  await page.getByRole("button", { name: /wake/iu }).click()

  await expect.element(page.getByText("This browser can't draw the pack")).toBeVisible()
  await expect.element(page.getByRole("button", { name: /connect/iu })).not.toBeInTheDocument()
  assert.isDefined(await failed)
})
