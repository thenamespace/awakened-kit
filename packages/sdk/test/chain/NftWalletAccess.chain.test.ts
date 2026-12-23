import type { AwakenedError } from "@awakened-fun/sdk"
import { Agent, Awakened, Identity, NftWallet, Write } from "@awakened-fun/sdk/effect"
import * as NftWalletAccess from "@awakened-fun/sdk/effect/NftWalletAccess"
import { assert } from "@effect/vitest"
import { DevnetTest } from "devnet/vitest/effect"
import { Effect } from "effect"
import { hashMessage } from "viem"

import { nft as ape, usdc } from "../devnet/agentContracts.ts"
import { Local } from "../devnet/index.ts"
import { holdNft, mistyped, nodeBehind, other, spender, withWallet } from "./clients.test-utils.ts"

const nft = { chainId: 1, ...ape } as const
const accept = "full-control"

const code = <A, R>(effect: Effect.Effect<A, AwakenedError.AwakenedError, R>) =>
  Effect.map(Effect.flip(effect), (error) => error.code)

// The holder, and an agent whose key is `other`.
const withAgentKey = Effect.gen(function*() {
  const setup = yield* withWallet({ atomic: true })
  const { account, ethereum, layer, options } = setup
  yield* holdNft(account.address)
  const address = yield* NftWallet.getAddress({ nft }).pipe(Effect.provide(layer))
  yield* ethereum.setBalance({ address, value: 10n ** 18n })
  yield* ethereum.setBalance({ address: other.address, value: 10n ** 18n })

  return { ...setup, address, agent: Awakened.layer({ ...options, account: other }) }
})

const allow = Write.send(NftWalletAccess.allow({ nft, address: other.address, accept }))
const access = Effect.all({
  isAllowed: NftWalletAccess.isAllowed({ nft, address: other.address }),
  all: NftWalletAccess.getAll({ nft })
})
const everyone = { isAllowed: true, all: { addresses: [other.address], isComplete: true } }
const nobody = { isAllowed: false, all: { addresses: [], isComplete: true } }

DevnetTest.layer(Local, { isolate: true })("NftWalletAccess", (it) => {
  it.effect("lets an address send and sign, until it is removed", () =>
    Effect.gen(function*() {
      const { agent, layer } = yield* withAgentKey
      const send = Write.send(NftWallet.send({ nft, to: spender, value: 1n })).pipe(Effect.provide(agent))
      const message = "Log in to example.com"

      const before = yield* access.pipe(Effect.provide(layer))
      yield* allow.pipe(Effect.provide(layer))
      const during = yield* access.pipe(Effect.provide(layer))
      yield* send
      const signature = yield* NftWallet.signMessage({ nft, message }).pipe(Effect.provide(agent))
      const isAccepted = NftWallet.isValidSignature({ nft, hash: hashMessage(message), signature }).pipe(
        Effect.provide(layer)
      )
      const accepted = yield* isAccepted
      yield* Write.send(NftWalletAccess.remove({ nft, address: other.address })).pipe(Effect.provide(layer))
      const after = yield* access.pipe(Effect.provide(layer))

      assert.deepStrictEqual([before, during, after], [nobody, everyone, nobody])
      assert.deepStrictEqual([accepted, yield* isAccepted], [true, false])
      assert.strictEqual(yield* code(send), "NOT_HOLDER")
    }))

  it.effect("ends when the NFT is sold, and comes back with the same holder", () =>
    Effect.gen(function*() {
      const { account, layer } = yield* withAgentKey
      yield* allow.pipe(Effect.provide(layer))

      yield* holdNft(spender)
      const sold = yield* access.pipe(Effect.provide(layer))
      yield* holdNft(account.address)
      const back = yield* access.pipe(Effect.provide(layer))

      assert.deepStrictEqual([sold, back], [nobody, everyone])
    }))

  it.effect("is for the holder alone to give, and to take back before a lock", () =>
    Effect.gen(function*() {
      const { agent, layer } = yield* withAgentKey
      yield* allow.pipe(Effect.provide(layer))

      const codes = [
        yield* code(Write.send(NftWalletAccess.allow({ nft, address: spender, accept }))).pipe(Effect.provide(agent)),
        ...yield* Effect.gen(function*() {
          const typo = yield* code(Write.send(NftWalletAccess.allow({ nft, address: mistyped, accept })))
          const custom = NftWalletAccess.allow({ nft, address: spender, accept, implementation: usdc })
          const unsupported = yield* code(Write.send(custom))
          yield* Write.send(NftWallet.lock({ nft, days: 1 }))
          const locked = yield* code(Write.send(NftWalletAccess.remove({ nft, address: other.address })))

          return [typo, unsupported, locked]
        }).pipe(Effect.provide(layer))
      ]

      assert.deepStrictEqual(codes, ["NOT_HOLDER", "INVALID_ARGUMENT", "NOT_SUPPORTED_BY_WALLET", "NFT_WALLET_LOCKED"])
    }))

  it.effect("makes Agent.verify warn, or say that it does not know", () =>
    Effect.gen(function*() {
      const { ethereum, layer, options } = yield* withAgentKey
      yield* Write.send([
        Identity.register({ nft, fileUrl: "" }),
        NftWalletAccess.allow({ nft, address: other.address, accept })
      ]).pipe(Effect.provide(layer))
      const granted = yield* ethereum.use((client) => client.getBlockNumber({ cacheTime: 0 }))
      yield* ethereum.use((client) => client.mine({ blocks: 1 }))
      const pruned = Awakened.layer({
        ...options,
        transports: nodeBehind(ethereum, ({ method, params }) => {
          if (method === "eth_getLogs" && BigInt(params[0].fromBlock) <= granted) {
            throw Object.assign(new Error("block range is not allowed"), { code: -32600 })
          }
        })
      })
      const check = Effect.map(
        Agent.verify({ nft }),
        (verification) => ({
          verdict: verification?.verdict,
          ...verification?.checks.find(({ id }) => id === "wallet.access")
        })
      )

      const warned = yield* check.pipe(Effect.provide(layer))
      const unread = yield* check.pipe(Effect.provide(pruned))

      assert.deepInclude(warned, { verdict: "valid", outcome: "warning" })
      assert.include(warned.message, other.address)
      assert.deepInclude(unread, { verdict: "valid", outcome: "unknown" })
    }))
})
