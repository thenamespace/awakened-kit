import { WalletError } from "@awakened-fun/sdk"
import { fromViem } from "@awakened-fun/sdk/internal/errors/fromViem"
import { assert, describe, it } from "@effect/vitest"
import {
  AtomicityNotSupportedError,
  AtomicReadyWalletRejectedUpgradeError,
  ContractFunctionExecutionError,
  ContractFunctionRevertedError,
  ContractFunctionZeroDataError,
  encodeErrorResult,
  HttpRequestError,
  InsufficientFundsError,
  parseAbi,
  TimeoutError,
  UserRejectedRequestError
} from "viem"

const contract = "0x00000000000000000000000000000000000000aa"
const url = "https://rpc.example/v2/sk_0123456789abcdef"

describe("fromViem", () => {
  // The error's ABI is the caller's: the data alone names an error of a contract the SDK knows.
  it("decodes the revert of a contract call and names the contract and function", () => {
    const abi = parseAbi(["function register() returns (uint256)", "error NotAuthorized()"])
    const data = encodeErrorResult({ abi, errorName: "NotAuthorized" })
    const error = new ContractFunctionExecutionError(
      new ContractFunctionRevertedError({ abi, data, functionName: "register" }),
      { abi, functionName: "register", contractAddress: contract }
    )

    const translated = fromViem(error, { operation: "Test.call" })

    assert.deepInclude(translated.reason, { _tag: "ContractReverted", errorName: "NotAuthorized" })
    assert.deepInclude(translated, { operation: "Test.call", contract, functionName: "register" })
  })

  it("reads a call that returned no data as a missing contract", () => {
    const error = fromViem(new ContractFunctionZeroDataError({ functionName: "ownerOf" }), { contract })

    assert.deepInclude(error.reason, { _tag: "ContractNotDeployed", address: contract })
  })

  it("tells the user's refusal and an empty balance apart from RPC failures", () => {
    const rejected = fromViem(new UserRejectedRequestError(new Error("denied")), {})
    const broke = fromViem(new InsufficientFundsError({}), {})

    assert.strictEqual(rejected._tag, "WalletError")
    assert.strictEqual(rejected.reason._tag, "UserRejected")
    assert.strictEqual(broke.reason._tag, "InsufficientEth")
  })

  it("reads HTTP 429 as rate limiting, with the URL's secret redacted", () => {
    const error = fromViem(new HttpRequestError({ url, status: 429 }), {})

    assert.strictEqual(error.reason._tag, "RateLimited")
    assert.isTrue(error.isRetryable)
    assert.notInclude(error.message, "sk_0123456789abcdef")
  })

  it("reads a timeout as retryable and any other failure as a failed RPC request", () => {
    const timeout = fromViem(new TimeoutError({ body: {}, url }), {})
    const other = fromViem(new HttpRequestError({ url, status: 502 }), {})

    assert.strictEqual(timeout.reason._tag, "RpcTimeout")
    assert.deepInclude(other.reason, { _tag: "RpcRequestFailed", status: 502, url: "https://rpc.example/v2/***" })
    assert.notInclude(other.message, "sk_0123456789abcdef")
  })

  it("passes an Awakened error through unchanged", () => {
    const error = new WalletError.WalletError({ reason: new WalletError.WalletNotConfigured({}) })

    assert.strictEqual(fromViem(error, { operation: "Write.send" }), error)
  })

  it.each([
    ["its holder refused the account upgrade", new AtomicReadyWalletRejectedUpgradeError(new Error("denied"))],
    ["it sends no atomic bundles", new AtomicityNotSupportedError(new Error("no"))]
  ])("reads a wallet that cannot batch because %s as WalletBatchUnsupported", (_, error) => {
    assert.strictEqual(fromViem(error, {}).reason._tag, "WalletBatchUnsupported")
  })
})
