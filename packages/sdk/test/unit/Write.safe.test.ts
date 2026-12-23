import { findExecution } from "@awakened-fun/sdk/internal/write/safeExecution"
import { assert, describe, it } from "@effect/vitest"
import { Option } from "effect"
import { encodeAbiParameters, type Hex, toEventSelector } from "viem"

const safeTxHash: Hex = "0x1111111111111111111111111111111111111111111111111111111111111111"
const executed: Hex = "0x2222222222222222222222222222222222222222222222222222222222222222"
const payment = encodeAbiParameters([{ type: "uint256" }], [0n])
const success = toEventSelector("ExecutionSuccess(bytes32,uint256)")
const failure = toEventSelector("ExecutionFailure(bytes32,uint256)")

describe("Safe executions", () => {
  it("finds a Safe v1.4 execution, which indexes the safeTxHash", () => {
    const execution = findExecution(
      [{ topics: [success, safeTxHash], data: payment, transactionHash: executed }],
      safeTxHash
    )

    assert.deepStrictEqual(execution, Option.some({ hash: executed, success: true }))
  })

  it("finds a failed Safe v1.3 execution, which logs the safeTxHash first in the data", () => {
    const data = encodeAbiParameters([{ type: "bytes32" }, { type: "uint256" }], [safeTxHash, 0n])

    const execution = findExecution([{ topics: [failure], data, transactionHash: executed }], safeTxHash)

    assert.deepStrictEqual(execution, Option.some({ hash: executed, success: false }))
  })

  it("ignores the executions of other Safe transactions", () => {
    const execution = findExecution(
      [{ topics: [success, executed], data: payment, transactionHash: executed }],
      safeTxHash
    )

    assert.isTrue(Option.isNone(execution))
  })
})
