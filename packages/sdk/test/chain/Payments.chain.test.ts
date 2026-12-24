import { type AwakenedError, Payments as PromisePayments, Plan, type Write as PromiseWrite } from "@awakened-fun/sdk"
import { Awakened, Identity, NftWallet, Payments, Write } from "@awakened-fun/sdk/effect"
import { assert } from "@effect/vitest"
import { Devnet } from "devnet/effect"
import { DevnetTest } from "devnet/vitest/effect"
import { Effect } from "effect"

import { nft as ape, wrappedName } from "../devnet/agentContracts.ts"
import { Local } from "../devnet/index.ts"
import {
  holdNft,
  other,
  registerElsewhere,
  sent,
  spender,
  withSafeWallet,
  withWallet,
  withWalletDuring
} from "./clients.test-utils.ts"

const nft = { chainId: 1, ...ape } as const
const register = Identity.register({ nft, fileUrl: "https://example.com/momo.json" })

const code = <A, R>(effect: Effect.Effect<A, AwakenedError.AwakenedError, R>) =>
  Effect.map(Effect.flip(effect), (error) => error.code)

const signed = (requests: ReadonlyArray<string>) => requests.filter((method) => method === "eth_signTypedData_v4")

const fiveMinutes = Effect.flatMap(Devnet.chain(Local, "ethereum"), (ethereum) => ethereum.clock.advance("5 minutes"))

DevnetTest.layer(Local, { isolate: true })("Payments", (it) => {
  it.effect("pays a new agent into the NFT's wallet, with one signature and one batch", () =>
    Effect.gen(function*() {
      const { account, layer, wallet } = yield* withWallet({ atomic: true })
      yield* holdNft(account.address)

      const { value: [, receiver] } = yield* Write.send([register, Payments.set({ nft })]).pipe(Effect.provide(layer))

      const awakened = yield* Awakened.Awakened.pipe(Effect.provide(layer))
      const [nftWallet, isCreated, paid] = yield* Effect.all([
        NftWallet.getAddress({ nft }),
        NftWallet.isCreated({ nft }),
        Effect.promise(() => PromisePayments.get(awakened, { nft }))
      ]).pipe(Effect.provide(layer))
      assert.deepStrictEqual([signed(wallet.requests).length, sent(wallet.requests)], [1, ["wallet_sendCalls"]])
      assert.deepStrictEqual([receiver.address, paid], [nftWallet, nftWallet])
      assert.isTrue(isCreated)
    }))

  it.effect("shows what it sends before anybody signs, and asks when that plan is sent", () =>
    Effect.gen(function*() {
      const { account, layer, wallet } = yield* withWallet({ atomic: true })
      yield* holdNft(account.address)
      const awakening = [register, Payments.set({ nft })] as const

      yield* Effect.gen(function*() {
        const plan = yield* Write.prepare(awakening)
        const simulation = yield* Write.simulate(plan)
        const copied = yield* code(Write.send(Plan.fromJson(Plan.toJson(plan))))
        const before = [...wallet.requests]
        const { plan: sentPlan, value: [{ agentId }, { address }] } = yield* Write.send(plan)

        assert.deepStrictEqual(plan.requirements, [{
          kind: "signature",
          description: `Allow agent ${agentId} to send its payments to ${address}`,
          account: account.address
        }])
        assert.deepStrictEqual([simulation.ok, copied], [true, "PLAN_UNSIGNED"])
        assert.deepStrictEqual([signed(before), sent(before)], [[], []])
        assert.strictEqual(signed(wallet.requests).length, 1)
        assert.deepStrictEqual([sentPlan.id, sentPlan.requirements], [plan.id, []])
        assert.deepStrictEqual(yield* Payments.get({ nft, agentId }), address)
      }).pipe(Effect.provide(layer))
    }))

  it.effect("estimates the gas of a write nobody signed yet, with what follows the signature", () =>
    Effect.gen(function*() {
      const { account, layer, wallet } = yield* withWallet()
      yield* holdNft(account.address)

      yield* Effect.gen(function*() {
        yield* Write.send(register)
        const set = Payments.set({ nft, to: account.address })
        const { gas } = yield* Write.estimateGas(set)
        const before = signed(wallet.requests)
        const { receipts } = yield* Write.send(set)

        assert.isAbove(Number(gas), Number(receipts[0]?.gasUsed))
        assert.deepStrictEqual(before, [])
      }).pipe(Effect.provide(layer))
    }))

  it.effect("pays into the NFT's wallet when a Safe holds the NFT", () =>
    Effect.gen(function*() {
      const { layer, safe } = yield* withSafeWallet
      yield* holdNft(safe.address)

      const [paid, nftWallet] = yield* Effect.gen(function*() {
        yield* Write.send([register, Payments.set({ nft })])

        return [yield* Payments.get({ nft }), yield* NftWallet.getAddress({ nft })]
      }).pipe(Effect.provide(layer))

      assert.strictEqual(paid, nftWallet)
    }))

  it.effect("creates the NFT's wallet only when the send or somebody else has not", () =>
    Effect.gen(function*() {
      const { account, layer } = yield* withWallet({ atomic: true })
      yield* holdNft(account.address)
      const calls = (writes: ReadonlyArray<PromiseWrite.Write.Any>) =>
        Effect.map(Write.prepare(writes), (plan) => plan.calls.length)

      const counts = yield* Effect.gen(function*() {
        const alone = yield* calls([register, Payments.set({ nft })])
        const together = yield* calls([register, NftWallet.create({ nft }), Payments.set({ nft })])
        yield* Write.send(NftWallet.create({ nft }))
        const created = yield* calls([register, Payments.set({ nft })])

        return { alone, together, created }
      }).pipe(Effect.provide(layer))

      assert.deepStrictEqual(counts, { alone: 3, together: 3, created: 2 })
    }))

  it.effect("pays the sender, or an address that signs, and stops", () =>
    Effect.gen(function*() {
      const { account, layer } = yield* withWallet()
      yield* holdNft(account.address)

      const paid = yield* Effect.gen(function*() {
        const none = yield* Payments.get({ nft })
        const { value: { agentId } } = yield* Write.send(register)
        const unset = yield* Payments.get({ nft })
        yield* Write.send(Payments.set({ nft, to: account.address }))
        const sender = yield* Payments.get({ nft })
        yield* Write.send(Payments.set({ nft, to: other.address, signer: other, agentId }))
        const signer = yield* Payments.get({ nft, agentId })
        yield* Write.send(Payments.clear({ nft }))

        return [none, unset, sender, signer, yield* Payments.get({ nft })]
      }).pipe(Effect.provide(layer))

      assert.deepStrictEqual(paid, [null, null, account.address, other.address, null])
    }))

  it.effect("refuses an address that did not sign, before the wallet opens", () =>
    Effect.gen(function*() {
      const { account, layer, wallet } = yield* withWallet({ atomic: true })
      yield* holdNft(account.address)
      const refused = (options: Partial<PromisePayments.set.Options>) =>
        code(Write.send([register, Payments.set({ nft, ...options })]))

      const codes = yield* Effect.all([
        refused({ to: other.address }),
        refused({ to: spender, signer: other }),
        refused({ to: "0x0000000000000000000000000000000000000000" })
      ]).pipe(Effect.provide(layer))

      assert.deepStrictEqual(codes, ["SIGNATURE_REQUIRED", "SIGNATURE_REQUIRED", "INVALID_ARGUMENT"])
      assert.deepStrictEqual([signed(wallet.requests), sent(wallet.requests)], [[], []])
    }))

  it.effect("asks nobody to sign for an NFT they do not hold", () =>
    Effect.gen(function*() {
      const { layer, wallet } = yield* withWallet({ atomic: true })

      const refused = yield* code(Write.send([register, Payments.set({ nft })])).pipe(Effect.provide(layer))

      assert.strictEqual(refused, "NOT_HOLDER")
      assert.deepStrictEqual(signed(wallet.requests), [])
    }))

  it.effect.each([
    { title: "the signature", method: "eth_signTypedData_v4", atomic: true, toWallet: false },
    { title: "a batch", method: "wallet_sendCalls", atomic: true, toWallet: true },
    { title: "a transaction", method: "eth_sendTransaction", atomic: false, toWallet: false }
  ])(
    "says that the signature expired when the holder waits with $title",
    ({ atomic, method, toWallet }) =>
      Effect.gen(function*() {
        const { account, layer } = yield* withWalletDuring(method, fiveMinutes, { atomic })
        yield* holdNft(account.address)
        const other = yield* withWallet()
        yield* Write.send(register).pipe(Effect.provide(other.layer))

        const expired = yield* code(Write.send(Payments.set({ nft, to: toWallet ? undefined : account.address }))).pipe(
          Effect.provide(layer)
        )

        assert.strictEqual(expired, "SIGNATURE_EXPIRED")
        assert.isNull(yield* Payments.get({ nft }).pipe(Effect.provide(layer)))
      })
  )

  it.effect("says so when somebody else took the expected agent ID", () =>
    Effect.gen(function*() {
      const { account, layer } = yield* withWalletDuring("wallet_sendCalls", registerElsewhere, { atomic: true })
      yield* holdNft(account.address)

      const refused = yield* code(Write.send([register, Payments.set({ nft })])).pipe(Effect.provide(layer))

      assert.strictEqual(refused, "AGENT_ID_TAKEN")
    }))

  it.effect("pays another address for a token without a wallet", () =>
    Effect.gen(function*() {
      const { account, layer } = yield* withWallet({ atomic: true })
      yield* holdNft(account.address, wrappedName)
      const name = { chainId: 1, ...wrappedName }
      const register = Identity.register({ nft: name, fileUrl: "https://example.com/name.json" })

      const refused = yield* code(Write.send([register, Payments.set({ nft: name })])).pipe(Effect.provide(layer))
      yield* Write.send([register, Payments.set({ nft: name, to: account.address })]).pipe(Effect.provide(layer))

      assert.strictEqual(refused, "NO_SINGLE_OWNER")
      assert.strictEqual(yield* Payments.get({ nft: name }).pipe(Effect.provide(layer)), account.address)
    }))
})
