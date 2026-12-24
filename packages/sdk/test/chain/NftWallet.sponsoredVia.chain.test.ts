import { type AwakenedError, Deployments } from "@awakened-fun/sdk"
import { Identity, NftWallet, Write } from "@awakened-fun/sdk/effect"
import { assert } from "@effect/vitest"
import { DevnetTest } from "devnet/vitest/effect"
import { Effect } from "effect"
import { createTestClient, createWalletClient, custom, type Hex, http, toHex, zeroHash } from "viem"
import { type BundlerClient, createBundlerClient, entryPoint06Abi } from "viem/account-abstraction"

import { moreTokenIds, newestAgentId, nft as ape } from "../devnet/agentContracts.ts"
import { Local } from "../devnet/index.ts"
import { holdNft, type local, sent, spender, withSafeWallet, withWallet } from "./clients.test-utils.ts"

const nft = { chainId: 1, ...ape } as const
const hat = { ...nft, tokenId: moreTokenIds[0] } as const
const second = { ...nft, tokenId: moreTokenIds[1] } as const
const fileUrl = "https://example.com/hat.json"

const code = <A, R>(effect: Effect.Effect<A, AwakenedError.AwakenedError, R>) =>
  Effect.map(Effect.flip(effect), (error) => error.code)

type Ethereum = Effect.Success<typeof local>["ethereum"]

// A bundler whose paymaster pays for everything.
const sponsor = ({ aa }: Ethereum) =>
  createBundlerClient({ transport: aa.bundler.transport, paymaster: aa.paymaster.client() })

// An app's server, which pays for everything too.
const serverOf = ({ accounts, chain, rpcUrl }: Ethereum) => {
  const account = accounts[2]!
  const client = createWalletClient({ account, chain, transport: http(rpcUrl) })

  return (...operations: ReadonlyArray<NftWallet.sponsoredVia.Operation>): Promise<Hex> =>
    client.writeContract({
      address: Deployments.ethereum.contracts.entryPoint,
      abi: entryPoint06Abi,
      functionName: "handleOps",
      args: [operations, account.address],
      // Without an estimate, a transaction that reverts is sent too.
      gas: 5_000_000n
    })
}

// A holder without ETH, whose NFT has a wallet that nobody created and that holds another NFT.
const withPoorHolder = Effect.gen(function*() {
  const setup = yield* withWallet()
  const { account, ethereum, layer } = setup
  yield* holdNft(account.address)
  const address = yield* NftWallet.getAddress({ nft }).pipe(Effect.provide(layer))
  yield* holdNft(address, hat)
  yield* ethereum.setBalance({ address: account.address, value: 0n })

  return { ...setup, address }
})

DevnetTest.layer(Local, { isolate: true })("NftWallet.sponsoredVia", (it) => {
  it.effect("sends through a bundler for a holder without ETH, and creates the wallet", () =>
    Effect.gen(function*() {
      const { address, allowance, approve, ethereum, layer, wallet } = yield* withPoorHolder
      const via = NftWallet.sponsoredVia({ nft, bundler: sponsor(ethereum) })

      const register = Identity.register({ nft: hat, fileUrl })
      const { value: [{ agentId }] } = yield* Write.send([register, approve(5n)], { via }).pipe(Effect.provide(layer))
      yield* Write.send(approve(6n), { via }).pipe(Effect.provide(layer))

      assert.strictEqual(agentId, newestAgentId + 1n)
      assert.strictEqual(yield* allowance(address), 6n)
      assert.deepStrictEqual(sent(wallet.requests), [])
    }))

  it.effect("sends through the app's own server, and takes nothing from the wallet", () =>
    Effect.gen(function*() {
      const { address, allowance, approve, ethereum, layer, wallet } = yield* withPoorHolder
      yield* ethereum.setBalance({ address, value: 7n })
      const via = NftWallet.sponsoredVia({ nft, relay: serverOf(ethereum) })

      const register = Identity.register({ nft: hat, fileUrl })
      const { value: [{ agentId }] } = yield* Write.send([register, approve(5n)], { via }).pipe(Effect.provide(layer))
      yield* Write.send(approve(6n), { via }).pipe(Effect.provide(layer))

      assert.strictEqual(agentId, newestAgentId + 1n)
      assert.strictEqual(yield* allowance(address), 6n)
      assert.strictEqual(yield* ethereum.use((client) => client.getBalance({ address })), 7n)
      assert.deepStrictEqual(sent(wallet.requests), [])
    }))

  it.effect("sends for a Safe that holds the NFT", () =>
    Effect.gen(function*() {
      const { allowance, approve, ethereum, layer, safe } = yield* withSafeWallet
      yield* holdNft(safe.address)
      const via = NftWallet.sponsoredVia({ nft, relay: serverOf(ethereum) })

      yield* Write.send(approve(5n), { via }).pipe(Effect.provide(layer))

      const address = yield* NftWallet.getAddress({ nft }).pipe(Effect.provide(layer))
      assert.strictEqual(yield* allowance(address), 5n)
    }))

  it.effect("fails when the bundler or the server says no, and when the server's transaction is not the operation", () =>
    Effect.gen(function*() {
      const { approve, ethereum, layer } = yield* withPoorHolder
      const unpaid = createBundlerClient({ transport: ethereum.aa.bundler.transport })
      const send = serverOf(ethereum)
      const failure = (options: NftWallet.sponsoredVia.Options) =>
        code(Write.send(approve(5n), { via: NftWallet.sponsoredVia(options), timeout: 100 }))

      const codes = yield* Effect.all([
        failure({ nft, bundler: unpaid }),
        failure({ nft, relay: () => Promise.reject(new Error("not one of our users")) }),
        failure({ nft, relay: () => Promise.resolve("0x") }),
        failure({ nft, relay: () => Promise.resolve(zeroHash) }),
        failure({ nft, relay: () => send() }),
        failure({ nft, relay: (operation) => send({ ...operation, signature: "0x" }) })
      ]).pipe(Effect.provide(layer))

      assert.deepStrictEqual(codes, [
        "BUNDLER_REFUSED",
        "ROUTE_FAILED",
        "ROUTE_FAILED",
        "RECEIPT_TIMEOUT",
        "ROUTE_FAILED",
        "TRANSACTION_REVERTED"
      ])
    }))

  it.effect("fails when the operation reverts in a transaction that succeeds", () =>
    Effect.gen(function*() {
      const { address, ethereum, layer } = yield* withPoorHolder
      const { aa, chain, rpcUrl } = ethereum
      const node = createTestClient({ mode: "anvil", chain, transport: http(rpcUrl) })
      const fill = ethereum.setBalance({ address, value: 7n })
      // The wallet's money goes after the holder signed and before the operation lands.
      const drain = () => node.setBalance({ address, value: 0n })
      const send = serverOf(ethereum)
      const bundler = createBundlerClient({
        paymaster: aa.paymaster.client(),
        transport: custom({
          request: async (request) => {
            if (request.method === "eth_sendUserOperation") await drain()

            return aa.bundler.transport({ chain }).request(request)
          }
        })
      })
      const relay = async (operation: NftWallet.sponsoredVia.Operation) => {
        await drain()

        return send(operation)
      }
      const pay = Write.fromCalls({ calls: [{ to: spender, data: "0x", value: 7n }] })

      const codes = yield* Effect.all([
        Effect.andThen(fill, code(Write.send(pay, { via: NftWallet.sponsoredVia({ nft, bundler }) }))),
        Effect.andThen(fill, code(Write.send(pay, { via: NftWallet.sponsoredVia({ nft, relay }) })))
      ]).pipe(Effect.provide(layer))

      assert.deepStrictEqual(codes, ["TRANSACTION_REVERTED", "TRANSACTION_REVERTED"])
    }))

  it.effect("knows its own operation when the server puts several in one transaction", () =>
    Effect.gen(function*() {
      const { account, address, allowance, approve, ethereum, layer } = yield* withPoorHolder
      yield* holdNft(account.address, second)
      const node = createTestClient({ mode: "anvil", chain: ethereum.chain, transport: http(ethereum.rpcUrl) })
      const send = serverOf(ethereum)
      const kept: Array<NftWallet.sponsoredVia.Operation> = []
      const later = NftWallet.sponsoredVia({
        nft: second,
        relay: (operation) => {
          kept.push(operation)

          return Promise.reject(new Error("not now"))
        }
      })
      // The operation it kept goes first, and reverts: its wallet has nothing left to pay with.
      const both = NftWallet.sponsoredVia({
        nft,
        relay: async (operation) => {
          await node.setBalance({ address: kept[0]!.sender, value: 0n })

          return send(...kept, operation)
        }
      })
      const pay = Write.fromCalls({ calls: [{ to: spender, data: "0x", value: 7n }] })
      const secondWallet = yield* NftWallet.getAddress({ nft: second }).pipe(Effect.provide(layer))
      yield* ethereum.setBalance({ address: secondWallet, value: 7n })

      yield* Effect.flip(Write.send(pay, { via: later })).pipe(Effect.provide(layer))
      yield* Write.send(approve(5n), { via: both }).pipe(Effect.provide(layer))

      assert.strictEqual(yield* allowance(address), 5n)
    }))

  it.effect("sends a plan it prepared before, and no plan of another account", () =>
    Effect.gen(function*() {
      const { address, allowance, approve, ethereum, layer } = yield* withPoorHolder
      const via = NftWallet.sponsoredVia({ nft, relay: serverOf(ethereum) })
      const failure = yield* Effect.gen(function*() {
        yield* Write.send(yield* Write.prepare(approve(5n), { via }), { via })

        return yield* code(Write.send(yield* Write.prepare(approve(6n)), { via }))
      }).pipe(Effect.provide(layer))

      assert.strictEqual(failure, "PLAN_INVALID")
      assert.strictEqual(yield* allowance(address), 5n)
    }))

  it.effect("refuses to pay gas the holder did not agree to, and a sponsor that does not pay", () =>
    Effect.gen(function*() {
      const { address, approve, ethereum, layer, wallet } = yield* withPoorHolder
      yield* ethereum.setBalance({ address, value: 10n ** 18n })
      const { aa, chain } = ethereum
      // A bundler that asks for all of the wallet's ETH.
      const greedy = custom({
        request: async (request) => {
          const answer = await aa.bundler.transport({ chain }).request(request) as object

          return request.method === "eth_estimateUserOperationGas"
            ? { ...answer, preVerificationGas: toHex(10n ** 18n / BigInt(request.params[0].maxFeePerGas)) }
            : answer
        }
      })
      const nothing = { getPaymasterStubData: async () => ({}), getPaymasterData: async () => ({}) } as never
      const failure = (bundler: BundlerClient, maxGasCost?: bigint) =>
        code(Write.send(approve(5n), { via: NftWallet.sponsoredVia({ nft, bundler, maxGasCost }) }))

      const codes = yield* Effect.all([
        failure(createBundlerClient({ transport: greedy })),
        failure(createBundlerClient({ transport: aa.bundler.transport }), 1n),
        failure(createBundlerClient({ transport: aa.bundler.transport, paymaster: nothing }))
      ]).pipe(Effect.provide(layer))
      const signatures = wallet.requests.filter((method) => method === "personal_sign")
      yield* Write.send(approve(5n), {
        via: NftWallet.sponsoredVia({ nft, bundler: createBundlerClient({ transport: aa.bundler.transport }) })
      }).pipe(Effect.provide(layer))

      assert.deepStrictEqual(codes, ["BUNDLER_REFUSED", "BUNDLER_REFUSED", "BUNDLER_REFUSED"])
      assert.deepStrictEqual(signatures, [])
    }))

  it.effect("believes the chain and not the server about its operation, and leaves no call of a step out", () =>
    Effect.gen(function*() {
      const { address, allowance, approve, ethereum, layer } = yield* withPoorHolder
      const send = serverOf(ethereum)
      const via = NftWallet.sponsoredVia({ nft, relay: send })

      const codes = yield* Effect.gen(function*() {
        const { hash } = yield* Write.send(approve(5n), { via })
        const old = NftWallet.sponsoredVia({ nft, relay: () => Promise.resolve(hash) })
        const plan = yield* Write.prepare(approve(6n), { via })
        const [step] = plan.steps
        const calls = [...step!.calls, ...step!.calls]

        return [
          yield* code(Write.send(approve(6n), { via: old })),
          yield* code(Write.send({ ...plan, calls, steps: [{ ...step!, calls }] }, { via }))
        ]
      }).pipe(Effect.provide(layer))

      assert.deepStrictEqual(codes, ["ROUTE_FAILED", "PLAN_INVALID"])
      assert.strictEqual(yield* allowance(address), 5n)
    }))

  it.effect("finds an operation whose server lost its answer, and resends one nobody has only when told to", () =>
    Effect.gen(function*() {
      const { address, ethereum, layer } = yield* withPoorHolder
      yield* ethereum.setBalance({ address, value: 100n })
      const send = serverOf(ethereum)
      const sentThenLost = NftWallet.sponsoredVia({
        nft,
        relay: async (operation) => {
          await send(operation)
          throw new Error("fetch failed")
        }
      })
      const neverSent = NftWallet.sponsoredVia({ nft, relay: () => Promise.reject(new Error("fetch failed")) })
      const via = NftWallet.sponsoredVia({ nft, relay: send })
      const pay = Write.fromCalls({ calls: [{ to: spender, data: "0x", value: 5n }] })
      const paid = ethereum.use((client) => client.getBalance({ address: spender }))

      const { balances, waited } = yield* Effect.gen(function*() {
        const lost = yield* Effect.flip(Write.send(pay, { via: sentThenLost }))
        yield* Write.resume({ id: lost.planId ?? "" }, { via })
        const once = yield* paid
        const unsent = yield* Effect.flip(Write.send(pay, { via: neverSent }))
        const waited = yield* code(Write.resume({ id: unsent.planId ?? "" }, { via, timeout: 200 }))
        const stillOnce = yield* paid
        yield* Write.resume({ id: unsent.planId ?? "" }, { via, ifMissing: "resend" })

        return { waited, balances: [once, stillOnce, yield* paid] }
      }).pipe(Effect.provide(layer))

      assert.strictEqual(waited, "RECEIPT_TIMEOUT")
      assert.deepStrictEqual(balances, [5n, 5n, 10n])
    }))

  it.effect("asks for no signature when the wallet is locked", () =>
    Effect.gen(function*() {
      const { account, approve, ethereum, layer, wallet } = yield* withPoorHolder
      yield* ethereum.setBalance({ address: account.address, value: 10n ** 18n })
      yield* Write.send(NftWallet.lock({ nft, days: 1 })).pipe(Effect.provide(layer))

      const via = NftWallet.sponsoredVia({ nft, relay: serverOf(ethereum) })
      const failure = yield* code(Write.send(approve(5n), { via })).pipe(Effect.provide(layer))

      assert.strictEqual(failure, "NFT_WALLET_LOCKED")
      assert.notInclude(wallet.requests, "personal_sign")
    }))
})
