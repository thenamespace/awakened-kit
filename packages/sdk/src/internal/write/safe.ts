import * as Effect from "effect/Effect"
import { type Address, type Hex, parseAbi } from "viem"
import { getCode } from "viem/actions"

import { isLocalAccount } from "../awakened/wallet.ts"
import { fromRead, type ReadError } from "../errors/fromViem.ts"
import { probeContract } from "../rpc/readContract.ts"
import type { Reader } from "../rpc/reader.ts"
import type { Signer } from "./signer.ts"

const safeAbi = parseAbi([
  "function VERSION() view returns (string)",
  "function getThreshold() view returns (uint256)"
])

/**
 * A Safe account: what tells it apart from other contract accounts.
 *
 * @internal
 */
export interface Safe {
  readonly address: Address
  readonly version: string
  /** How many owners must sign a Safe transaction. */
  readonly threshold: number
}

/**
 * A Safe transaction the wallet proposed: the `safeTxHash` the owners sign, and the block to look for its execution
 * from.
 *
 * @internal
 */
export interface Proposal {
  readonly safeTxHash: Hex
  readonly fromBlock: bigint
}

/**
 * The Safe that signs, or `undefined` for any other account: a Safe has code, a `VERSION` and a threshold.
 *
 * **Details**
 *
 * A chain that does not answer fails this. Taken for "not a Safe", its `safeTxHash` would pass for a transaction, and a
 * resume would propose it to the owners a second time.
 *
 * @internal
 */
export const safeOf = Effect.fnUntraced(function*(
  reader: Reader,
  { account, address }: Pick<Signer, "account" | "address">
): Effect.fn.Return<Safe | undefined, ReadError> {
  // A Safe has no key of its own.
  if (isLocalAccount(account)) return undefined

  const code = yield* Effect.tryPromise({
    try: () => getCode(reader.client, { address }),
    catch: (cause) => fromRead(cause, { ...reader.context, functionName: "eth_getCode" })
  })
  if (code === undefined || code === "0x") return undefined

  const [version, threshold] = yield* Effect.all([
    probeContract(reader, { address, abi: safeAbi, functionName: "VERSION" }),
    probeContract(reader, { address, abi: safeAbi, functionName: "getThreshold" })
  ], { concurrency: "unbounded" })

  return version === undefined || threshold === undefined
    ? undefined
    : { address, version, threshold: Number(threshold) }
})
