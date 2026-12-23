import { Awakened as PromiseAwakened, Deployments, Plan, Write as PromiseWrite } from "@awakened/sdk"
import { Awakened, Write } from "@awakened/sdk/effect"
import { assert } from "@effect/vitest"
import { DevnetTest } from "devnet/vitest/effect"
import { Deferred, Effect, Exit, Fiber } from "effect"
import {
  encodeFunctionData,
  type Hex,
  hexToBigInt,
  hexToNumber,
  http,
  parseEventLogs,
  zeroAddress,
  zeroHash
} from "viem"

import { agentAbi, nft } from "../devnet/agentContracts.ts"
import { Local } from "../devnet/index.ts"
import { holdNft, local, sent, withReadyWallet, withWallet } from "./clients.test-utils.ts"

const paymaster = { url: "https://paymaster.example" }

DevnetTest.layer(Local, { isolate: true })("Write.send", (it) => {
  it.effect("reports each step as it is submitted and confirmed, in order", () =>
    Effect.gen(function*() {
      const { allowance, approve, layer, wallet } = yield* withWallet({ atomic: false })
      const events: Array<string> = []

      const result = yield* Write.send([approve(1n), approve(2n)], {
        onStep: (event) => events.push(`${event.step.id}:${event.status}`)
      }).pipe(Effect.provide(layer))

      assert.deepStrictEqual(events, [
        "0.calls:submitted",
        "0.calls:confirmed",
        "1.calls:submitted",
        "1.calls:confirmed"
      ])
      assert.deepStrictEqual(sent(wallet.requests), ["eth_sendTransaction", "eth_sendTransaction"])
      assert.isUndefined(result.bundleId)
      assert.strictEqual(yield* allowance(), 2n)
    }))

  it.effect("sends two writes as one batch when the wallet sends atomic batches", () =>
    Effect.gen(function*() {
      const { allowance, approve, layer, wallet } = yield* withWallet({ atomic: true })

      const result = yield* Write.send([approve(1n), approve(2n)]).pipe(Effect.provide(layer))

      assert.deepStrictEqual(sent(wallet.requests), ["wallet_sendCalls"])
      assert.isDefined(result.bundleId)
      assert.strictEqual(yield* allowance(), 2n)
    }))

  it.effect("splits calls into batches of at most ten, which MetaMask takes", () =>
    Effect.gen(function*() {
      const { allowance, approve, layer, wallet } = yield* withWallet({ atomic: true })
      const amounts = [2n, 3n, 4n, 5n, 6n, 7n, 8n, 9n, 10n, 11n, 12n]

      yield* Write.send([approve(1n), ...amounts.map((amount) => approve(amount))]).pipe(Effect.provide(layer))

      assert.deepStrictEqual(sent(wallet.requests), ["wallet_sendCalls", "wallet_sendCalls"])
      assert.strictEqual(yield* allowance(), 12n)
    }))

  // MetaMask before its account upgrade.
  it.effect("batches with a wallet that has to upgrade the account first", () =>
    Effect.gen(function*() {
      const { allowance, approve, layer, wallet } = yield* withReadyWallet("accept")

      yield* Write.send([approve(1n), approve(2n)]).pipe(Effect.provide(layer))

      assert.deepStrictEqual(sent(wallet.requests), ["wallet_sendCalls"])
      assert.strictEqual(yield* allowance(), 2n)
    }))

  it.effect("sends one transaction per call when the holder refuses the account upgrade, unless a batch was asked for", () =>
    Effect.gen(function*() {
      const { allowance, approve, layer, wallet } = yield* withReadyWallet("refuse")

      const refused = yield* Effect.flip(Write.send([approve(1n), approve(2n)], { mode: "batch" })).pipe(
        Effect.provide(layer)
      )
      const before = sent(wallet.requests)
      yield* Write.send([approve(1n), approve(2n)]).pipe(Effect.provide(layer))

      assert.strictEqual(refused.reason._tag, "WalletBatchUnsupported")
      assert.deepStrictEqual(before, [])
      assert.deepStrictEqual(sent(wallet.requests), ["eth_sendTransaction", "eth_sendTransaction"])
      assert.strictEqual(yield* allowance(), 2n)
    }))

  it.effect("never batches in sequential mode, and resolves without the last receipt at zero confirmations", () =>
    Effect.gen(function*() {
      const { approve, layer, wallet } = yield* withWallet({ atomic: true })

      const result = yield* Write.send([approve(1n), approve(2n)], { mode: "sequential", confirmations: 0 }).pipe(
        Effect.provide(layer)
      )

      assert.deepStrictEqual(sent(wallet.requests), ["eth_sendTransaction", "eth_sendTransaction"])
      assert.deepStrictEqual(result.receipts.map((receipt) => receipt.transactionHash), [result.hashes[0]])
    }))

  it.effect("refuses batch mode and a paymaster the wallet cannot honour before any prompt", () =>
    Effect.gen(function*() {
      const { approve, layer, wallet } = yield* withWallet({ atomic: false })

      const batch = yield* Effect.flip(Write.send(approve(1n), { mode: "batch" })).pipe(Effect.provide(layer))
      const sponsored = yield* Effect.flip(Write.send(approve(1n), { paymaster })).pipe(Effect.provide(layer))

      assert.strictEqual(batch.reason._tag, "WalletBatchUnsupported")
      assert.strictEqual(sponsored.reason._tag, "UnsupportedOnDeployment")
      assert.deepStrictEqual(sent(wallet.requests), [])
    }))

  it.effect("sends a sponsored write as a batch, even to a wallet without atomic batches", () =>
    Effect.gen(function*() {
      const { allowance, approve, layer, wallet } = yield* withWallet({ atomic: false, paymaster: true })

      yield* Write.send(approve(3n), { paymaster }).pipe(Effect.provide(layer))

      assert.deepStrictEqual(sent(wallet.requests), ["wallet_sendCalls"])
      assert.strictEqual(yield* allowance(), 3n)
    }))

  it.effect("stops before the wallet prompt when the simulation reverts", () =>
    Effect.gen(function*() {
      const { approve, layer, overspend, wallet } = yield* withWallet({ atomic: false })

      const error = yield* Effect.flip(Write.send([approve(1n), overspend])).pipe(Effect.provide(layer))

      assert.strictEqual(error.reason._tag, "ContractReverted")
      assert.deepStrictEqual(sent(wallet.requests), [])
    }))

  it.effect("lands none of a batch when one of its calls reverts", () =>
    Effect.gen(function*() {
      const { allowance, approve, layer, nonce, overspend } = yield* withWallet({ atomic: true })
      const before = yield* nonce()

      const error = yield* Effect.flip(Write.send([approve(1n), overspend], { simulate: false })).pipe(
        Effect.provide(layer)
      )

      assert.strictEqual(error.reason._tag, "ContractReverted")
      assert.strictEqual(yield* nonce(), before)
      assert.strictEqual(yield* allowance(), 0n)
    }))

  it.effect("keeps what landed before a later transaction failed", () =>
    Effect.gen(function*() {
      const { allowance, approve, layer, overspend } = yield* withWallet({ atomic: false })

      const { error, progress } = yield* Effect.gen(function*() {
        const error = yield* Effect.flip(Write.send([approve(1n), overspend], { simulate: false }))

        return { error, progress: yield* Write.getProgress({ id: error.planId ?? "" }) }
      }).pipe(Effect.provide(layer))

      assert.strictEqual(error.reason._tag, "ContractReverted")
      assert.strictEqual(progress.status, "failed")
      assert.deepStrictEqual(Object.keys(progress.submitted), ["0.calls"])
      assert.strictEqual(yield* allowance(), 1n)
    }))

  it.effect("fails with UserRejected when the holder refuses the transaction", () =>
    Effect.gen(function*() {
      const { allowance, approve, layer } = yield* withWallet({ rejectAfter: 0 })

      const error = yield* Effect.flip(Write.send(approve(1n))).pipe(Effect.provide(layer))

      assert.strictEqual(error.reason._tag, "UserRejected")
      assert.strictEqual(yield* allowance(), 0n)
    }))

  it.effect("signs with a call's own local account when the client has none", () =>
    Effect.gen(function*() {
      const { account, allowance, approve, options } = yield* local

      yield* Write.send(approve(9n), { account }).pipe(Effect.provide(Awakened.layer(options)))

      assert.strictEqual(yield* allowance(), 9n)
    }))

  it.effect("rejects with the signal's reason and stops asking the RPC when aborted", () =>
    Effect.gen(function*() {
      const { account, approve, ethereum, options } = yield* local
      // Two clients that poll at the same pace; `asked` sees the method of each request.
      const client = (asked: (method: string) => void) =>
        PromiseAwakened.make({
          ...options,
          transports: {
            1: http(ethereum.rpcUrl, {
              onFetchRequest: async (request) => {
                const { method } = await request.clone().json() as { readonly method: string }
                asked(method)
              }
            })
          }
        })
      const waiting = yield* Deferred.make<void>()
      const polledThrice = yield* Deferred.make<void>()
      const requests: Array<string> = []
      let polls = 0
      const aborted = client((method) => {
        requests.push(method)
        if (method === "eth_blockNumber") Deferred.doneUnsafe(waiting, Exit.void)
      })
      const patient = client((method) => {
        polls += method === "eth_blockNumber" ? 1 : 0
        if (polls === 3) Deferred.doneUnsafe(polledThrice, Exit.void)
      })
      const controller = new AbortController()
      const reason = new Error("the user left")

      const { atAbort, rejection } = yield* Effect.gen(function*() {
        // Nothing is mined, so both writes wait for their receipt.
        yield* ethereum.use((client) => client.setAutomine(false))
        const pending = PromiseWrite.send(aborted, approve(1n), { account, signal: controller.signal }).catch(
          (error: unknown) => error
        )
        yield* Deferred.await(waiting)
        controller.abort(reason)
        const rejection = yield* Effect.promise(() => pending)
        const atAbort = requests.length
        // By the time the other write polled three times, one that kept polling would have asked again.
        const other = PromiseWrite.send(patient, approve(2n), { account: ethereum.accounts[1]! })
        yield* Deferred.await(polledThrice)
        yield* ethereum.mine()
        yield* Effect.promise(() => other)

        return { atAbort, rejection }
      }).pipe(Effect.ensuring(Effect.ignore(ethereum.use((client) => client.setAutomine(true)))))

      assert.strictEqual(rejection, reason)
      assert.strictEqual(requests.length, atAbort)
    }))

  // viem follows a replaced transaction to its replacement's receipt, which a cancellation gives a success status.
  it.effect("fails with TransactionReplaced when the wallet cancelled the transaction, though that landed", () =>
    Effect.gen(function*() {
      const { account, approve, ethereum, options } = yield* local
      // The pending transaction as the write's receipt wait first reads it: only then can it see a replacement.
      const seen = yield* Deferred.make<{ readonly nonce: Hex; readonly maxFeePerGas: Hex }>()
      const layer = Awakened.layer({
        ...options,
        account,
        storage: Plan.memoryStorage(),
        transports: {
          1: http(ethereum.rpcUrl, {
            onFetchResponse: async (response) => {
              const { result } = await response.clone().json() as {
                readonly result?: {
                  readonly blockNumber?: Hex | null
                  readonly nonce?: Hex
                  readonly maxFeePerGas?: Hex
                }
              }
              if (result?.blockNumber === null && result.nonce !== undefined && result.maxFeePerGas !== undefined) {
                Deferred.doneUnsafe(seen, Exit.succeed({ nonce: result.nonce, maxFeePerGas: result.maxFeePerGas }))
              }
            }
          })
        }
      })

      const error = yield* Effect.gen(function*() {
        yield* ethereum.use((client) => client.setAutomine(false))
        const fiber = yield* Effect.forkChild(Effect.flip(Write.send(approve(1n))).pipe(Effect.provide(layer)))
        const pending = yield* Deferred.await(seen)
        yield* ethereum.use((client) =>
          client.sendTransaction({
            account,
            to: account.address,
            value: 0n,
            nonce: hexToNumber(pending.nonce),
            maxFeePerGas: hexToBigInt(pending.maxFeePerGas) * 2n,
            maxPriorityFeePerGas: hexToBigInt(pending.maxFeePerGas)
          })
        )
        yield* ethereum.mine()

        return yield* Fiber.join(fiber)
      }).pipe(Effect.ensuring(Effect.ignore(ethereum.use((client) => client.setAutomine(true)))))

      assert.deepInclude(error.reason, { _tag: "TransactionReplaced", replacedBy: "cancelled" })
    }))
})

const { contracts } = Deployments.ethereum
const wallet = [contracts.accountImplementation, zeroHash, 1n, nft.address, nft.tokenId] as const

const register = Write.fromCalls({
  operation: "Test.register",
  calls: [{
    to: contracts.adapter,
    data: encodeFunctionData({
      abi: agentAbi,
      functionName: "register",
      args: [0, nft.address, nft.tokenId, "https://example.com/agent.json"]
    })
  }]
})
const createAccount = Write.fromCalls({
  operation: "Test.createAccount",
  calls: [{
    to: contracts.accountRegistry,
    data: encodeFunctionData({ abi: agentAbi, functionName: "createAccount", args: wallet })
  }]
})

DevnetTest.layer(Local, { isolate: true })("Write.send with the real agent contracts", (it) => {
  it.effect("gives an NFT its identity and its wallet in one batch", () =>
    Effect.gen(function*() {
      const { account, ethereum, layer, wallet: signer } = yield* withWallet({ atomic: true })
      yield* holdNft(account.address)

      const result = yield* Write.send([register, createAccount]).pipe(Effect.provide(layer))

      const receipts = yield* ethereum.use((client) =>
        Promise.all(result.hashes.map((hash) => client.getTransactionReceipt({ hash })))
      )
      const [minted] = parseEventLogs({
        abi: agentAbi,
        eventName: "Transfer",
        args: { from: zeroAddress },
        logs: receipts.flatMap((receipt) => receipt.logs)
      })
      const controls = yield* ethereum.use((client) =>
        client.readContract({
          address: contracts.adapter,
          abi: agentAbi,
          functionName: "isController",
          args: [minted!.args.tokenId, account.address]
        })
      )
      const owner = yield* ethereum.use(async (client) =>
        client.readContract({
          address: await client.readContract({
            address: contracts.accountRegistry,
            abi: agentAbi,
            functionName: "account",
            args: wallet
          }),
          abi: agentAbi,
          functionName: "owner"
        })
      )
      assert.deepStrictEqual(sent(signer.requests), ["wallet_sendCalls"])
      assert.strictEqual(minted?.address.toLowerCase(), contracts.identityRegistry.toLowerCase())
      assert.isTrue(controls)
      assert.strictEqual(owner, account.address)
    }))

  it.effect("names the agent contract's own error when somebody else's NFT is registered", () =>
    Effect.gen(function*() {
      const { layer } = yield* withWallet({ atomic: true })

      const error = yield* Effect.flip(Write.send(register)).pipe(Effect.provide(layer))

      assert.deepInclude(error.reason, { _tag: "ContractReverted", errorName: "NotController" })
    }))
})
