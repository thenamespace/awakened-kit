import { fromRevert } from "@awakened-fun/sdk/internal/errors/revert"
import { assert, describe, it } from "@effect/vitest"
import { encodeErrorResult, parseAbi } from "viem"

const token = "0x00000000000000000000000000000000000000AA"
const errors = parseAbi([
  "error Error(string)",
  "error ERC20InsufficientBalance(address sender, uint256 balance, uint256 needed)",
  "error InvalidOwnerOfResponse(address boundAddress, uint256 tokenId)",
  "error Unlisted()"
])

describe("fromRevert", () => {
  it("reads a token's shortfall from its custom error, amounts included", () => {
    const data = encodeErrorResult({ abi: errors, errorName: "ERC20InsufficientBalance", args: [token, 5n, 9n] })

    const error = fromRevert({ data }, { contract: token }, { operation: "Test.call" })

    assert.deepInclude(error.reason, { _tag: "InsufficientTokenBalance", token, available: 5n, required: 9n })
    assert.strictEqual(error.operation, "Test.call")
  })

  // USDC is one of the tokens that revert with text.
  it("reads the same shortfall from an older token's message", () => {
    const messages = [
      "ERC20: transfer amount exceeds balance",
      "ERC20: transfer amount exceeds allowance",
      "ERC20: insufficient allowance"
    ]

    const tags = messages.map((message) =>
      fromRevert({ data: encodeErrorResult({ abi: errors, errorName: "Error", args: [message] }) }, {}, {}).reason._tag
    )

    assert.deepStrictEqual(tags, ["InsufficientTokenBalance", "InsufficientAllowance", "InsufficientAllowance"])
  })

  it("names an agent contract's error and its arguments", () => {
    const data = encodeErrorResult({ abi: errors, errorName: "InvalidOwnerOfResponse", args: [token, 7n] })

    const error = fromRevert({ data }, {}, {})

    assert.deepInclude(error.reason, { _tag: "ContractReverted", errorName: "InvalidOwnerOfResponse" })
    assert.deepStrictEqual(Reflect.get(error.reason, "args"), [token, 7n])
  })

  // A contract chooses its own message, `constructor` included.
  it("keeps the text of a message it does not know", () => {
    const data = encodeErrorResult({ abi: errors, errorName: "Error", args: ["constructor"] })

    assert.deepInclude(fromRevert({ data }, {}, {}).reason, { _tag: "ContractReverted", detail: "constructor" })
  })

  it("keeps the data of an error no known contract declares", () => {
    const data = encodeErrorResult({ abi: errors, errorName: "Unlisted" })

    assert.deepInclude(fromRevert({ data }, {}, {}).reason, { _tag: "ContractReverted", errorName: undefined, data })
  })
})
