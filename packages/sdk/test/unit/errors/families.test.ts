import { AwakenedError, ChainError, NftWalletError, WalletError } from "@awakened-fun/sdk"
import { assert, describe, it } from "@effect/vitest"
import { Cause, Effect } from "effect"
import { inspect } from "node:util"
import { HttpRequestError, zeroAddress } from "viem"

import manifest from "../../../package.json" with { type: "json" }

describe("error families", () => {
  it("exposes the reason's code, hint, retryability and summary on the family", () => {
    const error = new ChainError.ChainError({ reason: new ChainError.RpcTimeout({ method: "eth_call" }) })

    assert.strictEqual(error._tag, "ChainError")
    assert.strictEqual(error.name, "ChainError")
    assert.strictEqual(error.code, "RPC_TIMEOUT")
    assert.isTrue(error.isRetryable)
    assert.strictEqual(error.hint, "Retry, or raise the transport's `timeout`.")
    assert.strictEqual(error.shortMessage, "The RPC request timed out")
    assert.strictEqual(error.cause, error.reason)
  })

  it("appends a reason's detail to its summary", () => {
    const reason = new WalletError.UserRejected({ detail: "the prompt was closed" })

    assert.strictEqual(reason.message, `${new WalletError.UserRejected({}).message}: the prompt was closed`)
  })

  it("lists the hint, code, context, docs page and version under the summary, in that order", () => {
    const error = new WalletError.WalletError({
      reason: new WalletError.WalletNotConfigured({}),
      operation: "Write.send",
      chainId: 1
    })

    assert.deepStrictEqual(error.metaMessages, [
      `Hint: ${error.hint}`,
      "Code: WALLET_NOT_CONFIGURED",
      "Operation: Write.send",
      "Chain: 1",
      "Docs: https://github.com/thenamespace/awakened-kit/blob/main/packages/sdk/src/WalletError.ts",
      `Version: @awakened-fun/sdk@${manifest.version}`
    ])
    assert.strictEqual(error.message, [error.shortMessage, "", ...error.metaMessages].join("\n"))
  })

  it("shows the cause's message with URLs redacted", () => {
    const cause = Object.assign(new Error("HTTP request failed.\n\nURL: https://rpc.example/v2/sk_0123456789abcdef"), {
      shortMessage: "HTTP request failed. URL: https://rpc.example/v2/sk_0123456789abcdef?key=1"
    })
    const error = new ChainError.ChainError({ reason: new ChainError.RpcRequestFailed({ cause }) })

    assert.strictEqual(error.details, "HTTP request failed. URL: https://rpc.example/v2/***")
    assert.include(error.message, "Details: HTTP request failed. URL: https://rpc.example/v2/***")
  })

  // Loggers and error trackers print what they are given, and the RPC's URL has the application's key in it.
  it("never prints the key in an RPC's URL, and keeps the cause's class and fields", () => {
    const secret = "sk_0123456789abcdef"
    const cause = new HttpRequestError({ url: `https://rpc.example/v2/${secret}`, status: 503 })
    const wrapped = new Error(`failed: https://rpc.example/v2/${secret}`, { cause })
    const error = new ChainError.ChainError({ reason: new ChainError.RpcRequestFailed({ cause: wrapped }) })

    const printed = [
      JSON.stringify(error),
      JSON.stringify(error.reason),
      inspect(error.reason, { depth: null, showHidden: true }),
      Cause.pretty(Cause.fail(error))
    ].join("\n")

    const kept = error.reason.cause as Error & { readonly cause: HttpRequestError }
    assert.include(printed, "https://rpc.example/v2/***")
    assert.notInclude(printed, secret)
    assert.instanceOf(kept.cause, HttpRequestError)
    assert.strictEqual(kept.cause.status, 503)
  })

  it("turns into JSON with its bigints as text", () => {
    const nft = { chainId: 1, address: zeroAddress, tokenId: 5n }
    const error = new NftWalletError.NftWalletError({
      reason: new NftWalletError.OwnershipCycle({ nft, to: zeroAddress }),
      operation: "NftWallet.send"
    })

    const json = JSON.parse(JSON.stringify(error))

    assert.deepInclude(json, { _tag: "NftWalletError", code: "OWNERSHIP_CYCLE", operation: "NftWallet.send" })
    assert.deepStrictEqual(json.reason.nft, { ...nft, tokenId: "5" })
  })

  it("recognises every family across package copies by its marker, not its class", () => {
    const error = new WalletError.WalletError({ reason: new WalletError.UserRejected({}) })
    const copy = { ...error, [AwakenedError.TypeId]: AwakenedError.TypeId }

    assert.isTrue(AwakenedError.isAwakenedError(error))
    assert.isTrue(WalletError.isWalletError(error))
    assert.isFalse(ChainError.isChainError(error))
    assert.isTrue(AwakenedError.isAwakenedError(copy))
    assert.isFalse(AwakenedError.isAwakenedError(new Error("boom")))
  })

  it.effect("narrows on the reason with Effect.catchReason", () =>
    Effect.gen(function*() {
      const failing = Effect.fail(
        new ChainError.ChainError({ reason: new ChainError.RateLimited({ url: "https://rpc.example" }) })
      )

      const url = yield* failing.pipe(
        Effect.catchReason("ChainError", "RateLimited", (reason) => Effect.succeed(reason.url))
      )

      assert.strictEqual(url, "https://rpc.example")
    }))
})
