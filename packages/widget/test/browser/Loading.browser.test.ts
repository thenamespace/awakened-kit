import { afterAll, assert, beforeAll, describe, expect, it } from "@effect/vitest"
import { page } from "vitest/browser"

import { nftOf, put } from "./site.ts"

/** The widget's own files the page has asked for so far, by name. */
const loaded = (which: RegExp): ReadonlyArray<string> =>
  performance.getEntriesByType("resource").flatMap(({ name }) => which.exec(name)?.[1] ?? [])

const parts = /internal\/(element\/flow|style\/(?:card|egg|ice)\/stage|agent\/actions)\.ts/u

// The order matters: what a page has loaded stays loaded.
describe("a site that wakes an NFT itself", () => {
  let site: ReturnType<typeof put>

  beforeAll(() => {
    site = put({ nft: nftOf(7), preload: "near", actions: { awaken: async () => ({ agentId: "1" }) } })
  })
  afterAll(() => site[Symbol.dispose]())

  it("loads only the button until somebody comes near", async () => {
    await expect.element(page.getByRole("button", { name: /wake/iu })).toBeVisible()
    await site.button.updateComplete

    assert.deepStrictEqual(loaded(parts), [])
    assert.deepStrictEqual(loaded(/sounds\/(.+)\.mp3/u), [])
  })

  describe("once it is open", () => {
    // Without a graphics card, the first picture alone takes seconds. The step is told once it is drawn.
    beforeAll(async () => {
      const step = site.told("step")
      await page.getByRole("button", { name: /wake/iu }).click()
      await step
    })

    it("loads only what this NFT needs", async () => {
      await page.getByRole("button", { name: "Tear open Toad #7" }).click()
      await page.getByRole("button", { name: "Awaken" }).click()
      await expect.element(page.getByRole("button", { name: "Done" })).toBeVisible()

      // The site wakes it, so the SDK is not needed.
      assert.sameMembers([...loaded(parts)], ["element/flow", "style/card/stage"])
      // One voice of eight, and no keys or stamp on a site that gives no names.
      assert.strictEqual(new Set(loaded(/sounds\/v-([a-z]+)\d\.mp3/u)).size, 1)
      assert.deepStrictEqual(loaded(/sounds\/(key|stamp)/u), [])
      // The sounds of the other styles.
      assert.deepStrictEqual(loaded(/sounds\/(crack|shell|knock|shatter|frost|melt|creak|smash)/u), [])
    })
  })
})
