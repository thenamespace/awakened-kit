import { Agent, Awakened, NftWallet, Write } from "@awakened-fun/sdk/effect"
import { assert, layer } from "@effect/vitest"
import { Effect } from "effect"
import { http } from "viem"
import { mainnet, sepolia } from "viem/chains"

// Agents people made. An agent never moves to another NFT. What their holders can change is not asserted.
const pinky = { chainId: 1, address: "0x06012c8cf97BEaD5deAe237070F9587f8E7A266d", tokenId: 92044n } as const
const onBase = { chainId: 8453, address: "0x28aBE9CDB6E7ef0274166d411941b3A6fE6Ac7Ee", tokenId: 375n } as const
const onRobinhood = { chainId: 4663, address: "0xd3C8CcD8e46B4856d2135ABF4d2F5e1eCAa40935", tokenId: 1n } as const
// The SDK's own test sale made this one.
const onSepolia = {
  chainId: 11155111,
  address: "0xA7759aB7F358A845e8f07dBd6B1BB75fFfd7F443",
  tokenId: 2n
} as const

// A testnet is reached only when an app names it.
const client = Awakened.layer({ chain: mainnet, transports: { [sepolia.id]: http() } })

layer(client, { excludeTestServices: true })("Agents on the real chains", (it) => {
  it.effect("reads the agent of a CryptoKitty", () =>
    Effect.gen(function*() {
      const agent = yield* Agent.get({ nft: pinky })

      assert.strictEqual(agent.identity?.agentId, 57013n)
    }))

  it.effect("finds it by its ID, and by its name", () =>
    Effect.gen(function*() {
      const byId = yield* Agent.find({ chainId: 1, agentId: 57013n })
      const byName = yield* Agent.find({ text: "pinky", collection: pinky })

      assert.deepStrictEqual(byId.items.map(({ nft }) => nft), [pinky])
      assert.include(byName.items.map(({ agentId }) => agentId), 57013n)
    }))

  it.effect.each([
    { chain: "Ethereum", nft: pinky, agentId: 57013n },
    { chain: "Base", nft: onBase, agentId: 1241291n },
    { chain: "Robinhood", nft: onRobinhood, agentId: 28673n },
    { chain: "Sepolia", nft: onSepolia, agentId: 13179n }
  ])("verifies an agent on $chain", ({ agentId, nft }) =>
    Effect.gen(function*() {
      const verification = yield* Agent.verify({ nft, agentId })

      assert.strictEqual(verification?.agentId, agentId)
      assert.deepInclude(verification?.checks[0], { id: "identity.bound", outcome: "passed" })
    }))
  // Simulated as the holder and never sent, so it needs no key. Robinhood's public RPC slows down after a few calls.
  it.effect.each([
    { chain: "Ethereum", nft: pinky },
    { chain: "Base", nft: onBase }
  ])("would send from the wallet of an NFT on $chain", ({ nft }) =>
    Effect.gen(function*() {
      const { holder } = yield* Agent.get({ nft })
      const nothing = Write.fromCalls({ chainId: nft.chainId, calls: [{ to: nft.address, data: "0x06fdde03" }] })

      const simulation = yield* Write.simulate(nothing, {
        account: holder ?? undefined,
        via: NftWallet.via({ nft })
      })

      assert.isTrue(simulation.ok)
    }))
})
