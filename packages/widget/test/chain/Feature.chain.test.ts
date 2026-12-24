import { Agent, AgentFile, Awakened, ChainError, Identity, NameError, Plan, Write } from "@awakened-fun/sdk"
import { type Actions, Feature, OwnedNft } from "@awakened-fun/widget"
import { actionsOf } from "@awakened-fun/widget/internal/agent/actions"
import { assert } from "@effect/vitest"
import type { DevnetWalletOptions } from "devnet/viem"
import { DevnetTest } from "devnet/vitest/effect"
import { Effect, Schema } from "effect"

import { holdNft, local, sent } from "../../../sdk/test/chain/clients.test-utils.ts"
import { nft as token } from "../../../sdk/test/devnet/agentContracts.ts"
import { Local } from "../../../sdk/test/devnet/index.ts"

const ape = Schema.decodeUnknownSync(OwnedNft.OwnedNft)({
  chainId: 1,
  address: token.address,
  tokenId: token.tokenId,
  name: "Bored Ape #2222",
  description: "a".repeat(300),
  image: { url: "https://example.com/copy.png", originalUrl: "ipfs://QmApe2222" }
})

const issued = new Map<string, bigint>([["momo", 1n]])

const issuer = {
  parent: "example.eth",
  find: async ({ tokenId }: { readonly tokenId: bigint }) =>
    [...issued].flatMap(([label, owner]) => owner === tokenId ? [`${label}.example.eth`] : [])[0] ?? null,
  check: async (label: string) => issued.has(label) ? "taken" as const : "free" as const,
  issue: async (
    { label, nft: { tokenId } }: { readonly label: string; readonly nft: { readonly tokenId: string } }
  ) => {
    if (label === "late") throw new NameError.NameError({ reason: new NameError.LabelTaken({ label }) })
    issued.set(label, BigInt(tokenId))

    return `${label}.example.eth`
  }
}

const features = [
  Feature.nftWallet(),
  Feature.payments(),
  Feature.links(({ tokenId }) => ({ web: `https://example.com/${tokenId}` })),
  Feature.name({ issuer })
]

/** The widget's own actions for somebody who holds the ape, and what their wallet was asked for. */
const withApe = Effect.fnUntraced(function*(options: DevnetWalletOptions) {
  const { account, ethereum, options: setup } = yield* local
  yield* holdNft(account.address)
  const wallet = ethereum.wallet(account, options)
  const client = Awakened.make({ ...setup, wallet: wallet.client, storage: Plan.memoryStorage() })
  const progress: Array<Actions.Progress> = []
  const actions = actionsOf({ client, features })
  const awaken = () => actions.awaken!(ape, { onProgress: (next) => progress.push(next) })

  return { account, actions, awaken, client, ethereum, progress, asked: () => sent(wallet.requests).length }
})

DevnetTest.layer(Local, { isolate: true })("Waking with the SDK", (it) => {
  it.effect("sets up every feature with one approval, and asks for nothing when it is awake already", () =>
    Effect.gen(function*() {
      const { account, actions, asked, awaken, client } = yield* withApe({ atomic: true })

      const woken = yield* Effect.promise(awaken)
      const agent = yield* Effect.promise(() => Agent.get(client, { nft: ape }))
      const file = yield* Effect.promise(() => AgentFile.get(client, { nft: ape }))
      const again = yield* Effect.promise(awaken)
      const status = yield* Effect.promise(() => actions.status!([ape], { account: account.address }))

      assert.isTrue(typeof woken === "object" && typeof again === "object")
      if (woken === "cancelled" || again === "cancelled") return
      assert.strictEqual(agent.wallet?.isCreated, true)
      assert.strictEqual(agent.paymentAddress, agent.wallet?.address)
      assert.deepStrictEqual([woken.agentId, woken.wallet], [`${agent.identity?.agentId}`, agent.wallet?.address])
      assert.deepStrictEqual(
        [file?.name, file?.image, file?.description?.length, file?.services],
        ["Bored Ape #2222", "ipfs://QmApe2222", 280, [{ name: "web", endpoint: "https://example.com/2222" }]]
      )
      assert.strictEqual(asked(), 1)
      assert.strictEqual(again.agentId, woken.agentId)
      assert.strictEqual(status[0]?.agentId, woken.agentId)
    }))

  it.effect("is awake when the holder approves the registration and refuses the rest", () =>
    Effect.gen(function*() {
      const { awaken, client, progress } = yield* withApe({ atomic: false, rejectAfter: 1 })

      const woken = yield* Effect.promise(awaken)
      const agent = yield* Effect.promise(() => Agent.get(client, { nft: ape }))

      if (woken === "cancelled") return assert.fail("it was registered")
      assert.strictEqual(woken.agentId, `${agent.identity?.agentId}`)
      assert.isNull(woken.wallet)
      assert.isDefined(woken.error)
      assert.deepStrictEqual(progress, ["sent", "next"])
    }))

  it.effect("sends nothing when the holder refuses", () =>
    Effect.gen(function*() {
      const { awaken, client } = yield* withApe({ atomic: true, rejectAfter: 0 })

      assert.strictEqual(yield* Effect.promise(awaken), "cancelled")
      assert.isNull((yield* Effect.promise(() => Agent.get(client, { nft: ape }))).identity)
    }))

  it.effect("never asks the wallet twice for an NFT it is still waking", () =>
    Effect.gen(function*() {
      const { asked, awaken } = yield* withApe({ atomic: true })

      const [first, second] = yield* Effect.promise(() => Promise.all([awaken(), awaken()]))

      assert.strictEqual(first, second)
      assert.strictEqual(asked(), 1)
    }))

  it.effect("waits for a registration that was slow to land instead of sending another", () =>
    Effect.gen(function*() {
      const { account, ethereum, nonce, options: setup } = yield* local
      yield* holdNft(account.address)
      const before = yield* nonce()
      const client = Awakened.make({ ...setup, account, storage: Plan.memoryStorage() })
      // The page before this one: its transaction is out, and nobody waited for it.
      yield* ethereum.use((node) => node.setAutomine(false))
      const failure = yield* Effect.promise(() =>
        Write.send(client, Identity.register({ nft: ape, fileUrl: "https://example.com/a.json" }), { timeout: 200 })
          .then(() => null, (error: unknown) => error)
      )
      const waiting = actionsOf({ client }).awaken!(ape, { onProgress: () => undefined })
      yield* ethereum.mine()
      yield* ethereum.use((node) => node.setAutomine(true))
      const woken = yield* Effect.promise(() => waiting)

      assert.isTrue(ChainError.isChainError(failure) && failure.reason._tag === "ReceiptTimeout")
      assert.isTrue(woken !== "cancelled" && typeof woken.agentId === "string")
      assert.strictEqual(yield* nonce(), before + 1)
    }))

  it.effect("gives a free name, and says when it is taken before or while it is asked for", () =>
    Effect.gen(function*() {
      const { actions, awaken } = yield* withApe({ atomic: true })
      yield* Effect.promise(awaken)
      const name = (text: string) => Effect.promise(() => actions.name!(ape, text))

      assert.strictEqual(yield* name("Momo"), "taken")
      assert.strictEqual(yield* name("Late"), "taken")
      assert.deepStrictEqual(yield* name("Mr. Noël"), { address: "mr-noel.example.eth" })
      // The answer got lost, and they ask again.
      assert.deepStrictEqual(yield* name("Mr. Noël"), { address: "mr-noel.example.eth" })
      assert.strictEqual(
        (yield* Effect.promise(() => actions.status!([ape], { account: null })))[0]?.name,
        "mr-noel.example.eth"
      )
    }))
})
