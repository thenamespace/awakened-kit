import { Awakened as PromiseAwakened, Plan, Write as PromiseWrite } from "@awakened-fun/sdk"
import { Awakened, Write } from "@awakened-fun/sdk/effect"
import { readContractOrUndefined } from "@awakened-fun/sdk/internal/rpc/readContract"
import { make as makeReader, on } from "@awakened-fun/sdk/internal/rpc/reader"
import { assert } from "@effect/vitest"
import { DevnetTest } from "devnet/vitest/effect"
import { Array as Arr, Effect, Result } from "effect"
import { createWalletClient, custom, erc20Abi, http } from "viem"

import { Local } from "../devnet/index.ts"
import { local, sent, spender, withWallet } from "./clients.test-utils.ts"

DevnetTest.layer(Local, { isolate: true })("Awakened on two chains", (it) => {
  it.effect("signs with a local account, a wallet or a wallet getter, from `make` and from `fromViem`", () =>
    Effect.gen(function*() {
      const { account, allowance, approve, ethereum, options } = yield* local
      const injected = ethereum.wallet(account).client
      const viem = createWalletClient({ account, chain: ethereum.chain, transport: http(ethereum.rpcUrl) })
      const clients = {
        account: PromiseAwakened.make({ ...options, account }),
        wallet: PromiseAwakened.make({ ...options, wallet: injected }),
        getter: PromiseAwakened.make({ ...options, wallet: () => Promise.resolve(injected) }),
        viem: PromiseAwakened.fromViem(viem)
      }

      const allowances = yield* Effect.forEach(Object.values(clients), (awakened, index) =>
        Effect.andThen(
          Effect.tryPromise(() => PromiseWrite.send(awakened, approve(BigInt(index + 1)))),
          allowance()
        ))

      assert.deepStrictEqual(allowances, [1n, 2n, 3n, 4n])
    }))

  it.effect("fails with the same error in the Promise API and the Effect API", () =>
    Effect.gen(function*() {
      const { account, options, overspend } = yield* local

      const fromPromise = yield* Effect.tryPromise(() =>
        PromiseWrite.send(PromiseAwakened.make({ ...options, account }), overspend).catch((error: unknown) => error)
      )
      const fromEffect = yield* Effect.flip(Write.send(overspend)).pipe(
        Effect.provide(Awakened.layer({ ...options, account }))
      )

      assert.strictEqual(fromEffect.reason._tag, "ContractReverted")
      assert.deepInclude(fromPromise, { _tag: fromEffect._tag, code: fromEffect.code, message: fromEffect.message })
    }))

  it.effect("asks a wallet to switch to each write's chain", () =>
    Effect.gen(function*() {
      const { account, allowance, approve, base, ethereum, options } = yield* local
      const wallets = { 1: ethereum.wallet(account), 8453: base.wallet(account) }
      let connected: keyof typeof wallets = 1
      const switched: Array<string> = []
      // One browser wallet over both chains: it moves to the chain it is asked for.
      const wallet = createWalletClient({
        account: account.address,
        chain: ethereum.chain,
        transport: custom({
          request: async (request: { readonly method: string; readonly params?: unknown }) => {
            if (request.method !== "wallet_switchEthereumChain") {
              return wallets[connected].provider.request(request as never)
            }
            const [{ chainId }] = request.params as readonly [{ readonly chainId: `0x${string}` }]
            switched.push(chainId)
            connected = Number(chainId) as keyof typeof wallets

            return null
          }
        })
      })
      const layer = Awakened.layer({ ...options, wallet, storage: Plan.memoryStorage() })

      yield* Effect.gen(function*() {
        yield* Write.send(approve(1n, ethereum.chainId))
        yield* Write.send(approve(2n, base.chainId))
        yield* Write.send(approve(3n, ethereum.chainId))
      }).pipe(Effect.provide(layer))

      assert.deepStrictEqual(switched, ["0x2105", "0x1"])
      assert.strictEqual(yield* allowance(account.address, ethereum.chainId), 3n)
      assert.strictEqual(yield* allowance(account.address, base.chainId), 2n)
    }))

  it.effect("signs on another chain itself with the local account of a viem client", () =>
    Effect.gen(function*() {
      const { account, allowance, approve, base, ethereum, options } = yield* local
      const viem = createWalletClient({ account, chain: ethereum.chain, transport: http(ethereum.rpcUrl) })
      const layer = Awakened.layerViem(viem, { transports: options.transports, publicRpc: false })

      yield* Write.send(approve(5n, base.chainId)).pipe(Effect.provide(layer))

      assert.strictEqual(yield* allowance(account.address, base.chainId), 5n)
    }))

  it.effect("fails with ChainMismatch before sending when the wallet stays on another chain", () =>
    Effect.gen(function*() {
      const { approve, layer, wallet } = yield* withWallet({ chainId: 10 })

      const error = yield* Effect.flip(Write.send(approve(1n))).pipe(Effect.provide(layer))

      assert.deepInclude(error.reason, { _tag: "ChainMismatch", expectedChainId: 1, actualChainId: 10 })
      assert.include(wallet.requests, "wallet_switchEthereumChain")
      assert.deepStrictEqual(sent(wallet.requests), [])
    }))

  it.effect("sends concurrent reads of one chain as one request, and each chain's in its own", () =>
    Effect.gen(function*() {
      const { base, ethereum, options, token } = yield* local
      const requests: Array<string> = []
      const counted = (url: string, chain: string) =>
        http(url, {
          onFetchRequest: () => {
            requests.push(chain)
          }
        })
      const awakened = PromiseAwakened.make({
        ...options,
        transports: { 1: counted(ethereum.rpcUrl, "ethereum"), 8453: counted(base.rpcUrl, "base") }
      })
      const balances = Effect.fnUntraced(function*(chainId: number) {
        const reader = yield* Effect.fromResult(
          Result.flatMap(makeReader(awakened, {}, {}), (main) => on(main, chainId))
        )

        return yield* Effect.forEach(
          Arr.range(1, 20),
          () =>
            readContractOrUndefined(reader, {
              address: token,
              abi: erc20Abi,
              functionName: "balanceOf",
              args: [spender]
            }),
          { concurrency: "unbounded" }
        )
      })

      const read = yield* Effect.all([balances(1), balances(8453)], { concurrency: "unbounded" })

      assert.deepStrictEqual(read.flat(), Arr.replicate(0n, 40))
      assert.deepStrictEqual(requests.sort(), ["base", "ethereum"])
    }))
})
