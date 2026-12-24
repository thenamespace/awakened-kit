import type { AwakenedError } from "@awakened-fun/sdk"
import { Identity, NftWallet, Payments, Write } from "@awakened-fun/sdk/effect"
import * as Sale from "@awakened-fun/sdk/effect/Sale"
import { assert } from "@effect/vitest"
import { DevnetTest } from "devnet/vitest/effect"
import { Effect } from "effect"
import { type Address, concat, encodeFunctionData, parseAbi, toEventSelector } from "viem"

import { moreTokenIds, nft as ape } from "../devnet/agentContracts.ts"
import { Local } from "../devnet/index.ts"
import { holdNft, other as buyer, sent, spender, withPeople } from "./clients.test-utils.ts"

const nft = { chainId: 1, ...ape } as const
const inside = { ...ape, tokenId: moreTokenIds[0] } as const
const [oldFile, newFile] = ["https://seller.example/a.json", "https://buyer.example/a.json"]
const nothing = { allowances: [], nfts: [], operators: [], isComplete: true }
const stubborn: Address = "0x00000000000000000000000000000000000000dd"
const abi = parseAbi([
  "function approve(address to, uint256 value)",
  "function setApprovalForAll(address operator, bool approved)"
])

const code = <A, R>(effect: Effect.Effect<A, AwakenedError.AwakenedError, R>) =>
  Effect.map(Effect.flip(effect), (error) => error.code)

// A token that says `spender` may take 1 from `owner`, whatever anybody does. An empty call makes it say so. It refuses to
// change that, except to an account that calls it straight away, which the NFT's wallet never is in a transaction.
const stubbornToken = (owner: Address) =>
  concat([
    "0x3615602557", // An empty call goes to the event.
    "0x5f3560e01c63dd62ed3e14601c57", // So does `allowance`, to its answer.
    "0x333214601c57", // A direct call gets it too.
    "0x5f5ffd", // Anything else reverts.
    "0x5b60015f5260205ff3",
    "0x5b73",
    spender,
    "0x73",
    owner,
    "0x7f",
    toEventSelector("Approval(address,address,uint256)"),
    "0x5f5fa300"
  ])

// An agent that is paid at the seller's address, and a wallet others may take from.
const withAgent = Effect.gen(function*() {
  const setup = yield* withPeople
  const { account, layer, token } = setup
  yield* holdNft(account.address)
  const address = yield* NftWallet.getAddress({ nft }).pipe(Effect.provide(layer))
  yield* holdNft(address, inside)
  yield* Write.send([
    Identity.register({ nft, fileUrl: oldFile }),
    Payments.set({ nft, to: account.address }),
    NftWallet.send({
      nft,
      calls: [
        { to: token, data: encodeFunctionData({ abi, functionName: "approve", args: [spender, 5n] }) },
        {
          to: ape.address,
          data: encodeFunctionData({ abi, functionName: "approve", args: [spender, inside.tokenId] })
        },
        { to: ape.address, data: encodeFunctionData({ abi, functionName: "setApprovalForAll", args: [spender, true] }) }
      ]
    })
  ]).pipe(Effect.provide(layer))

  return { ...setup, address }
})

const state = Effect.gen(function*() {
  const identity = yield* Identity.get({ nft })

  return {
    paymentAddress: yield* Payments.get({ nft }),
    fileUrl: identity?.fileUrl,
    exposure: yield* NftWallet.getExposure({ nft })
  }
})

DevnetTest.layer(Local, { isolate: true })("Sale.reset", (it) => {
  it.effect("removes what the seller left, for the new holder alone", () =>
    Effect.gen(function*() {
      const { account, layer, otherLayer } = yield* withAgent
      const before = yield* state.pipe(Effect.provide(layer))
      yield* holdNft(buyer.address)

      const seller = yield* code(Write.send(Sale.reset({ nft }))).pipe(Effect.provide(layer))
      const after = yield* Effect.andThen(Write.send(Sale.reset({ nft, fileUrl: newFile })), state).pipe(
        Effect.provide(otherLayer)
      )

      assert.deepStrictEqual([before.paymentAddress, before.exposure.allowances.length], [account.address, 1])
      assert.strictEqual(seller, "NOT_HOLDER")
      assert.deepStrictEqual(after, { paymentAddress: null, fileUrl: newFile, exposure: nothing })
    }))

  it.effect("sends nothing when nothing is left to remove", () =>
    Effect.gen(function*() {
      const { account, layer, otherLayer, wallet } = yield* withPeople
      yield* holdNft(account.address)

      yield* Effect.gen(function*() {
        yield* Write.send([
          Identity.register({ nft, fileUrl: oldFile }),
          NftWallet.create({ nft }),
          Payments.set({ nft })
        ])
        const before = sent(wallet.requests).length
        const { hashes } = yield* Write.send(Sale.reset({ nft }))
        const paidAt = yield* Payments.get({ nft })
        const stranger = yield* code(Write.send(Sale.reset({ nft }))).pipe(Effect.provide(otherLayer))

        assert.strictEqual(stranger, "NOT_HOLDER")
        assert.deepStrictEqual([hashes, sent(wallet.requests).length - before], [[], 0])
        // The NFT's own wallet goes with the NFT, so the agent may still be paid there.
        assert.strictEqual(paidAt, yield* NftWallet.getAddress({ nft }))
      }).pipe(Effect.provide(layer))
    }))

  it.effect("stops the payments and leaves the allowances of a locked wallet, with a warning", () =>
    Effect.gen(function*() {
      const { layer } = yield* withAgent

      yield* Effect.gen(function*() {
        yield* Write.send(NftWallet.lock({ nft, days: 1 }))
        const { plan } = yield* Write.send(Sale.reset({ nft }))
        const { exposure, paymentAddress } = yield* state

        assert.deepStrictEqual(plan.warnings.map(({ code }) => code), ["ALLOWANCES_STAY"])
        assert.deepStrictEqual([paymentAddress, exposure.allowances.length, exposure.operators.length], [null, 1, 1])
      }).pipe(Effect.provide(layer))
    }))

  it.effect("closes the other allowances when one token refuses", () =>
    Effect.gen(function*() {
      const { account, address, ethereum, layer } = yield* withAgent
      yield* ethereum.use((client) => client.setCode({ address: stubborn, bytecode: stubbornToken(address) }))
      yield* ethereum.use((client) => client.impersonateAccount({ address: account.address }))
      yield* ethereum.send({ account: account.address, to: stubborn })

      const { exposure, warnings } = yield* Effect.gen(function*() {
        const { plan } = yield* Write.send(Sale.reset({ nft }))

        return { warnings: plan.warnings.map(({ code }) => code), exposure: yield* NftWallet.getExposure({ nft }) }
      }).pipe(Effect.provide(layer))

      assert.deepStrictEqual(warnings, ["ALLOWANCES_STAY"])
      assert.deepStrictEqual(exposure, {
        ...nothing,
        allowances: [{ token: stubborn, spender, amount: 1n }]
      })
    }))

  it.effect("needs an agent for a file", () =>
    Effect.gen(function*() {
      const { account, layer } = yield* withPeople
      yield* holdNft(account.address)

      const refused = yield* code(Write.send(Sale.reset({ nft, fileUrl: newFile }))).pipe(Effect.provide(layer))

      assert.strictEqual(refused, "NOT_REGISTERED")
    }))
})
