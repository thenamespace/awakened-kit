import { Plan } from "@awakened-fun/sdk"
import { Awakened, Write } from "@awakened-fun/sdk/effect"
import { assert } from "@effect/vitest"
import { DevnetTest } from "devnet/vitest/effect"
import { Effect } from "effect"
import { type Address, createWalletClient, custom, type Hex, http } from "viem"

import { Local } from "../devnet/index.ts"
import { local, nodeBehind, withWallet } from "./clients.test-utils.ts"

const alice: Address = "0x00000000000000000000000000000000000a11ce"
const bob: Address = "0x0000000000000000000000000000000000000b0b"
const pay = (...to: ReadonlyArray<Address>) =>
  Write.fromCalls({ operation: "Test.pay", calls: to.map((address) => ({ to: address, data: "0x", value: 5n })) })

type Request = { readonly method: string; readonly params?: any }

// A wallet of the test's account whose requests go through `answer` first: what it returns, unless that is `undefined`, is
// what the SDK sees.
const setup = Effect.fnUntraced(function*(atomic: boolean) {
  const base = yield* withWallet({ atomic })
  const { ethereum } = base
  const storage = Plan.memoryStorage()
  const walletThat = (answer: (request: Request, ask: () => Promise<unknown>) => unknown) =>
    createWalletClient({
      account: base.account.address,
      chain: ethereum.chain,
      transport: custom({
        request: async (request: Request) => {
          const ask = () => base.wallet.provider.request(request as never)

          return (await answer(request, ask)) ?? ask()
        }
      }, { retryCount: 0 })
    })
  const paid = (address: Address) => ethereum.use((client) => client.getBalance({ address }))

  return { ...base, paid, storage, walletThat }
})

DevnetTest.layer(Local, { isolate: true })("Write, when an answer is lost", (it) => {
  it.effect("waits for a transaction no node knows, and sends it again only when the app says so", () =>
    Effect.gen(function*() {
      const { ethereum, layer, options, paid, storage, wallet } = yield* setup(false)
      const node = http(ethereum.rpcUrl)({ chain: ethereum.chain })
      const plan = (yield* Write.send(pay(alice)).pipe(Effect.provide(layer))).plan
      const sent = yield* Write.getProgress({ id: plan.id }).pipe(Effect.provide(layer))
      const [hash] = sent.submitted["calls"] ?? []
      // An honest node that never heard of it, as when the wallet sent it through a private relay.
      const layerWithout = Awakened.layer({
        ...options,
        storage,
        wallet: wallet.client,
        transports: {
          1: custom({
            request: async (request: Request) => request.params?.[0] === hash ? null : node.request(request as never)
          })
        }
      })
      const pending = { ...sent, status: "pending" as const }

      const waited = yield* Effect.flip(Write.resume(pending, { timeout: 200 })).pipe(Effect.provide(layerWithout))
      const between = yield* paid(alice)
      yield* Write.resume(pending, { ifMissing: "resend" }).pipe(Effect.provide(layerWithout))

      assert.strictEqual(waited.reason._tag, "ReceiptTimeout")
      assert.strictEqual(between, 5n)
      assert.strictEqual(yield* paid(alice), 10n)
    }))

  it.effect("sends nothing again when the node fails to say whether it knows a transaction", () =>
    Effect.gen(function*() {
      const { ethereum, layer, options, paid, storage, wallet } = yield* setup(false)
      const { plan } = yield* Write.send(pay(alice)).pipe(Effect.provide(layer))
      const sent = yield* Write.getProgress({ id: plan.id }).pipe(Effect.provide(layer))
      const failing = Awakened.layer({
        ...options,
        storage,
        wallet: wallet.client,
        transports: nodeBehind(ethereum, ({ method }) => {
          if (method === "eth_getTransactionByHash") throw Object.assign(new Error("limit"), { code: -32005 })
        })
      })

      const error = yield* Effect.flip(Write.resume({ ...sent, status: "pending" }, { ifMissing: "resend" })).pipe(
        Effect.provide(failing)
      )

      assert.strictEqual(error.reason._tag, "RateLimited")
      assert.strictEqual(yield* paid(alice), 5n)
    }))

  it.effect("asks again about a bundle its wallet did not answer for, and resends one it forgot only when told to", () =>
    Effect.gen(function*() {
      const { options, paid, storage, walletThat } = yield* setup(true)
      let isBusy = true
      const layer = Awakened.layer({
        ...options,
        storage,
        wallet: walletThat(({ method }) => {
          if (method !== "wallet_getCallsStatus" || !isBusy) return undefined
          isBusy = false
          throw Object.assign(new Error("busy"), { code: -32000 })
        })
      })
      const forgetful = Awakened.layer({
        ...options,
        storage,
        wallet: walletThat(({ method, params }) => {
          if (method === "wallet_getCallsStatus" && params[0] === bundle) {
            throw Object.assign(new Error("unknown bundle"), { code: 5730 })
          }

          return undefined
        })
      })

      const { bundleId, plan } = yield* Write.send(pay(alice, bob)).pipe(Effect.provide(layer))
      const bundle = bundleId
      const sent = yield* Write.getProgress({ id: plan.id }).pipe(Effect.provide(layer))
      const pending = { ...sent, status: "pending" as const, submitted: {} }
      const waited = yield* Effect.flip(Write.resume(pending, { timeout: 200 })).pipe(Effect.provide(forgetful))
      const between = yield* paid(bob)
      yield* Write.resume(pending, { ifMissing: "resend" }).pipe(Effect.provide(forgetful))

      assert.isFalse(isBusy)
      assert.strictEqual(waited.reason._tag, "ReceiptTimeout")
      assert.strictEqual(between, 5n)
      assert.strictEqual(yield* paid(bob), 10n)
    }))

  it.effect("finds a local account's transaction whose broadcast got no answer", () =>
    Effect.gen(function*() {
      const { ethereum, options } = yield* local
      const node = http(ethereum.rpcUrl)({ chain: ethereum.chain })
      let isLost = false
      const layer = Awakened.layer({
        ...options,
        account: ethereum.accounts[3]!,
        storage: Plan.memoryStorage(),
        transports: {
          1: custom({
            request: async (request: Request) => {
              const answer = await node.request(request as never)
              if (request.method === "eth_sendRawTransaction" && !isLost) {
                isLost = true
                throw new Error("The request took too long to respond.")
              }

              return answer
            }
          })
        }
      })

      const failed = yield* Effect.flip(Write.send(pay(alice))).pipe(Effect.provide(layer))
      yield* Write.resume({ id: failed.planId ?? "" }).pipe(Effect.provide(layer))

      assert.isTrue(isLost)
      assert.strictEqual(yield* ethereum.use((client) => client.getBalance({ address: alice })), 5n)
    }))

  it.effect("sends a local account's transaction again at once when the node had refused it", () =>
    Effect.gen(function*() {
      const { ethereum, options } = yield* local
      let isRefused = false
      const layer = Awakened.layer({
        ...options,
        account: ethereum.accounts[3]!,
        storage: Plan.memoryStorage(),
        transports: nodeBehind(ethereum, ({ method }) => {
          if (method !== "eth_sendRawTransaction" || isRefused) return
          isRefused = true
          throw Object.assign(new Error("txpool is full"), { code: -32000 })
        })
      })

      const failed = yield* Effect.flip(Write.send(pay(alice))).pipe(Effect.provide(layer))
      yield* Write.resume({ id: failed.planId ?? "" }).pipe(Effect.provide(layer))

      assert.isTrue(isRefused)
      assert.strictEqual(yield* ethereum.use((client) => client.getBalance({ address: alice })), 5n)
    }))

  it.effect("asks a wallet it switched to another chain for a transaction only once", () =>
    Effect.gen(function*() {
      const { account, base, ethereum, options } = yield* local
      const wallet = ethereum.wallet(account, { atomic: false })
      let chainId: number = base.chainId
      let asked = 0
      const client = createWalletClient({
        account: account.address,
        chain: base.chain,
        transport: custom({
          request: async (request: Request) => {
            if (request.method === "eth_chainId") return `0x${chainId.toString(16)}`
            if (request.method === "wallet_switchEthereumChain") {
              chainId = Number(request.params[0].chainId)

              return null
            }
            if (request.method !== "eth_sendTransaction") return wallet.provider.request(request as never)
            asked++
            await wallet.provider.request(request as never)
            throw Object.assign(new Error("Internal JSON-RPC error."), { code: -32603 })
          }
        })
      })

      yield* Effect.flip(Write.send(pay(alice))).pipe(
        Effect.provide(Awakened.layer({ ...options, wallet: client, storage: Plan.memoryStorage() }))
      )

      assert.strictEqual(asked, 1)
      assert.strictEqual(yield* ethereum.use((client) => client.getBalance({ address: alice })), 5n)
    }))

  it.effect("sends what is left of a plan once when two callers resume it at the same time", () =>
    Effect.gen(function*() {
      const { account, ethereum, options, paid, storage } = yield* setup(false)
      const page = (rejectAfter: number | undefined) =>
        Awakened.layer({
          ...options,
          wallet: ethereum.wallet(account, { atomic: false, rejectAfter }).client,
          storage
        })
      const failed = yield* Effect.flip(Write.send([pay(alice), pay(bob)])).pipe(Effect.provide(page(1)))
      const id = failed.planId ?? ""

      const [first, second] = yield* Effect.all([
        Write.resume({ id }),
        Effect.flip(Write.resume({ id }))
      ], { concurrency: 2 }).pipe(Effect.provide(page(undefined)))
      // Once the first is done, the plan can be resumed again.
      const after = yield* Write.resume({ id }).pipe(Effect.provide(page(undefined)))

      assert.strictEqual(second.reason._tag, "PlanInProgress")
      assert.deepStrictEqual(after.hashes, first.hashes)
      assert.strictEqual(yield* paid(bob), 5n)
    }))

  it.effect("sends the second call of a step whose first bundle failed before it landed", () =>
    Effect.gen(function*() {
      const { options, paid, storage, walletThat } = yield* setup(true)
      const id = "0xabc1"
      // The bundle fails off chain (EIP-5792 status 400), and later the user stops between the two calls.
      const failed = { id, version: "2.0.0", chainId: "0x1", status: 400, atomic: true, receipts: [] }
      let sends = 0
      const layer = Awakened.layer({
        ...options,
        storage,
        wallet: walletThat(({ method }) => {
          if (method === "wallet_sendCalls") return { id }
          if (method === "wallet_getCallsStatus") return failed
          if (method === "eth_sendTransaction" && ++sends === 2) throw Object.assign(new Error("no"), { code: 4001 })

          return undefined
        })
      })

      const { planId = "" } = yield* Effect.flip(Write.send(pay(alice, bob))).pipe(Effect.provide(layer))
      const resume = Write.resume({ id: planId }, { mode: "sequential" }).pipe(Effect.provide(layer))
      const stopped = yield* Effect.flip(resume)
      const between = [yield* paid(alice), yield* paid(bob)]
      yield* resume

      assert.strictEqual(stopped.reason._tag, "UserRejected")
      assert.deepStrictEqual(between, [5n, 0n])
      assert.deepStrictEqual([yield* paid(alice), yield* paid(bob)], [5n, 5n])
    }))

  it.effect("reconciles the call a transaction makes, so the step's others are neither skipped nor repeated", () =>
    Effect.gen(function*() {
      const { account, ethereum, options, paid, storage, walletThat } = yield* setup(false)
      let sends = 0
      let lost: Hex = "0x"
      const layer = Awakened.layer({
        ...options,
        storage,
        wallet: walletThat(async ({ method }, ask) => {
          if (method !== "eth_sendTransaction" || ++sends !== 2) return undefined
          lost = await ask() as Hex
          throw new Error("the wallet's window closed")
        })
      })

      const { planId: id = "" } = yield* Effect.flip(Write.send(pay(alice, bob, alice))).pipe(Effect.provide(layer))
      const unrelated = yield* ethereum.send({ account, to: bob, value: 1n })
      const refused = yield* Effect.flip(Write.reconcile({ id, step: "calls", hash: unrelated.hash })).pipe(
        Effect.provide(layer)
      )
      yield* Write.reconcile({ id, step: "calls", hash: lost }).pipe(Effect.provide(layer))
      yield* Write.resume({ id }).pipe(Effect.provide(layer))

      assert.deepInclude(refused.reason, { _tag: "InvalidArgument", argument: "hash" })
      assert.deepStrictEqual([yield* paid(alice), yield* paid(bob)], [10n, 6n])
    }))

  it.effect("stops when the user switches a wallet client without a chain to another one", () =>
    Effect.gen(function*() {
      const { account, base, ethereum, options } = yield* local
      const wallets = [
        ethereum.wallet(account, { atomic: false }),
        base.wallet(account, { atomic: false })
      ] as const
      let isOnBase = false
      const client = createWalletClient({
        account: account.address,
        transport: custom({
          request: (request: Request) => wallets[isOnBase ? 1 : 0].provider.request(request as never)
        })
      })

      const error = yield* Effect.flip(
        Write.send([pay(alice), pay(bob)], {
          onStep: ({ status }) => {
            isOnBase = status === "confirmed"
          }
        })
      ).pipe(Effect.provide(Awakened.layer({ ...options, wallet: client, storage: Plan.memoryStorage() })))

      assert.strictEqual(error.reason._tag, "ChainMismatch")
      assert.strictEqual(yield* base.use((client) => client.getBalance({ address: bob })), 0n)
    }))
})
