import type { Actions } from "@awakened-fun/widget"
import { assert, describe, expect, it } from "@effect/vitest"
import { page, userEvent } from "vitest/browser"

import { nftOf, put } from "./site.ts"

const press = (name: string | RegExp) => page.getByRole("button", { name }).click()

describe("a visitor with one NFT", () => {
  it("opens the pack, wakes it and gives it a name that is free", async () => {
    const nft = nftOf(7)
    const woken: Array<bigint> = []
    using site = put({
      nft,
      parent: "example.eth",
      actions: {
        awaken: async ({ tokenId }) => {
          woken.push(tokenId)
          return { agentId: "12", hash: "0xabc" }
        },
        name: async (_, name) => name === "Momo" ? "taken" : "named"
      }
    })
    const awake = site.told("awake")
    const named = site.told("named")

    await press(/wake/iu)
    await press("Tear open Toad #7")
    await press("Awaken")
    assert.deepStrictEqual(await awake, { nft, agentId: "12", wallet: null, hash: "0xabc", error: null })

    await page.getByLabelText("Name", { exact: true }).fill("Momo")
    await press("Name it Momo")
    await expect.element(page.getByText("momo.example.eth is taken. Try another.")).toBeVisible()
    await page.getByLabelText("Name", { exact: true }).fill("Lady Bug")
    await press("Name it Lady Bug")
    assert.deepStrictEqual(await named, { nft, name: "Lady Bug", address: "lady-bug.example.eth" })

    await press("Done")
    await expect.element(page.getByRole("button", { name: "Lady Bug, Toad #7" })).toBeVisible()
    assert.deepStrictEqual(woken, [7n])
  })

  it("can try again after the wallet was closed", async () => {
    const answers: Array<Actions.Awakened | "cancelled"> = ["cancelled", { agentId: "12" }]
    using site = put({ nft: nftOf(7), actions: { awaken: async () => answers.shift() ?? "cancelled" } })
    const awake = site.told<{ readonly agentId: string }>("awake")

    await press(/wake/iu)
    await press("Tear open Toad #7")
    await press("Awaken")
    await expect.element(page.getByText("Wallet closed, nothing spent")).toBeVisible()
    await press("Awaken")

    assert.strictEqual((await awake).agentId, "12")
  })

  it("sees an NFT that is an agent already awake, with nothing to wake", async () => {
    using _ = put({ nft: nftOf(7), actions: { awaken: async () => ({}), status: async () => [{ name: "momo.eth" }] } })

    await press(/^momo/iu)

    await expect.element(page.getByRole("button", { name: "Done" })).toBeVisible()
    assert.strictEqual(page.getByRole("button", { name: "Awaken" }).query(), null)
  })

  it("closes with Escape, and can open it again", async () => {
    using _ = put({ nft: nftOf(7), actions: { awaken: async () => ({}) } })

    await press(/wake/iu)
    await expect.element(page.getByRole("button", { name: "Tear open Toad #7" })).toBeVisible()
    await userEvent.keyboard("{Escape}")
    await expect.element(page.getByRole("dialog")).not.toBeInTheDocument()
    await press(/wake/iu)

    await expect.element(page.getByRole("button", { name: "Tear open Toad #7" })).toBeVisible()
  })
})

it("goes from the wallet to the list to the pack that was picked", async () => {
  using site = put({
    account: null,
    actions: {
      connect: () => {
        site.button.nfts = [nftOf(1), nftOf(2)]
        site.button.account = "0x8ba1f109551bD432803012645Ac136ddd64DBA72"
      },
      awaken: async () => ({})
    }
  })

  await press(/wake/iu)
  await press(/connect/iu)
  await press("Toad #2")

  await expect.element(page.getByRole("button", { name: "Tear open Toad #2" })).toBeVisible()
})
