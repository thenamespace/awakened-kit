import type { Actions } from "@awakened-fun/widget"
import { afterEach, assert, beforeEach, describe, expect, it } from "@effect/vitest"
import { page, userEvent } from "vitest/browser"

import { nftOf, put } from "./site.ts"

const press = (name: string | RegExp) => page.getByRole("button", { name }).click()

const nft = nftOf(7)
const cry = "Tear open Toad #7"

describe("with the pack open", () => {
  let site: ReturnType<typeof put>

  // Without a graphics card, the first picture alone takes seconds. The step is told once it is drawn.
  beforeEach(async () => {
    site = put({ nft, parent: "example.eth", actions: { awaken: async () => ({ agentId: "12" }) } })
    const step = site.told("step")
    await press(/wake/iu)
    await step
  })
  afterEach(() => site[Symbol.dispose]())

  it("tears it, wakes the NFT and gives it a name", async () => {
    const woken: Array<bigint> = []
    site.button.actions = {
      awaken: async ({ tokenId }) => {
        woken.push(tokenId)
        return { agentId: "12", hash: "0xabc" }
      },
      name: async () => "named"
    }
    const awake = site.told("awake")
    const named = site.told("named")

    await press(cry)
    await press("Awaken")
    assert.deepStrictEqual(await awake, { nft, agentId: "12", wallet: null, hash: "0xabc", error: null })
    await page.getByLabelText("Name", { exact: true }).fill("Lady Bug")
    await press("Name it Lady Bug")
    assert.deepStrictEqual(await named, { nft, name: "Lady Bug", address: "lady-bug.example.eth" })

    await press("Done")
    await expect.element(page.getByRole("button", { name: "Lady Bug, Toad #7" })).toBeVisible()
    assert.deepStrictEqual(woken, [7n])
  })

  it("can try again after the wallet was closed", async () => {
    const answers: Array<Actions.Awakened | "cancelled"> = ["cancelled", { agentId: "12" }]
    site.button.actions = { awaken: async () => answers.shift() ?? "cancelled" }
    const awake = site.told<{ readonly agentId: string }>("awake")

    await press(cry)
    await press("Awaken")
    await expect.element(page.getByText("Wallet closed, nothing spent")).toBeVisible()
    await press("Awaken")

    assert.strictEqual((await awake).agentId, "12")
  })

  it("closes with Escape, and can open it again", async () => {
    await userEvent.keyboard("{Escape}")
    await expect.element(page.getByRole("dialog")).not.toBeInTheDocument()
    await press(/wake/iu)

    await expect.element(page.getByRole("button", { name: cry })).toBeVisible()
  })
})

it("is asked for a name when the agent has none, and for another when that is taken", async () => {
  using site = put({
    nft,
    parent: "example.eth",
    actions: {
      awaken: async () => ({}),
      status: async () => [{ agentId: "12" }],
      name: async (_, name) => name === "Momo" ? "taken" : "named"
    }
  })
  const named = site.told("named")

  await press(/toad #7/iu)
  await page.getByLabelText("Name", { exact: true }).fill("Momo")
  await press("Name it Momo")
  await expect.element(page.getByText("momo.example.eth is taken. Try another.")).toBeVisible()
  await page.getByLabelText("Name", { exact: true }).fill("Lady Bug")
  await press("Name it Lady Bug")

  assert.deepStrictEqual(await named, { nft, name: "Lady Bug", address: "lady-bug.example.eth" })
})

it("sees an NFT that is an agent already awake, with nothing to wake", async () => {
  using _ = put({ nft, actions: { awaken: async () => ({}), status: async () => [{ name: "momo.eth" }] } })

  await press(/^momo/iu)

  await expect.element(page.getByRole("button", { name: "Done" })).toBeVisible()
  assert.strictEqual(page.getByRole("button", { name: "Awaken" }).query(), null)
})

it("answers a click before the rest is loaded, and can be closed again before it is", async () => {
  using site = put({ nft, preload: "near", actions: { awaken: async () => ({}) } })
  await expect.element(page.getByRole("button", { name: /wake/iu })).toBeVisible()

  site.button.open()
  await site.button.updateComplete
  const dialog = site.button.shadowRoot!.querySelector("dialog")!
  assert.isTrue(dialog.open)
  await site.button.close()
  assert.isFalse(dialog.open)
  await press(/wake/iu)

  await expect.element(page.getByRole("button", { name: cry })).toBeVisible()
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

describe("with an egg", () => {
  const crack = "Crack open Toad #7"
  const awaken = () => page.getByRole("button", { name: "Awaken" })
  let site: ReturnType<typeof put>

  beforeEach(async () => {
    site = put({ nft, appearance: { style: "egg" }, actions: { awaken: async () => ({ agentId: "12" }) } })
    const step = site.told("step")
    await press(/wake/iu)
    await step
  })
  afterEach(() => site[Symbol.dispose]())

  it("opens at the third tap, and the NFT wakes up in its shell", async () => {
    const awake = site.told<{ readonly agentId: string }>("awake")

    await press(crack)
    await press(crack)
    await expect.element(page.getByText("One more")).toBeVisible()
    assert.isNull(awaken().query())
    await press(crack)
    await press("Awaken")

    assert.strictEqual((await awake).agentId, "12")
    await expect.element(page.getByRole("button", { name: "Turn the shell around" })).toBeVisible()
  })

  it("opens with one press of a key", async () => {
    const egg = page.getByRole("button", { name: crack })
    await expect.element(egg).toBeVisible()
    egg.element().focus()
    await userEvent.keyboard("{Enter}")

    await expect.element(awaken()).toBeVisible()
  })
})

it("shows the newest style when the site changes it while the first one is being built", async () => {
  using site = put({ nft, actions: { awaken: async () => ({}) } })
  await press(/wake/iu)
  // The stage is in the page from when it is being built, and tells its step when that is done.
  const root = site.button.shadowRoot!
  await new Promise<void>((resolve) => {
    const look = () => root.querySelector(".scene") !== null && resolve()
    new MutationObserver(look).observe(root, { childList: true, subtree: true })
    look()
  })

  site.button.appearance = { style: "egg" }

  await expect.element(page.getByRole("button", { name: "Crack open Toad #7" })).toBeVisible()
})
