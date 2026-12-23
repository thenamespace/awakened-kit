import * as Effect from "effect/Effect"
import {
  type Abi,
  type Address,
  type ContractFunctionArgs,
  type ContractFunctionName,
  type ContractFunctionReturnType,
  encodeFunctionData,
  type Hex
} from "viem"
import { call as viemCall, readContract as viemReadContract } from "viem/actions"

import type * as AwakenedError from "../../AwakenedError.ts"
import { stateOf } from "../awakened/awakened.ts"
import { fromViem, isRevert } from "../errors/fromViem.ts"
import { ContractRead, ReadFailure } from "./batch.ts"
import { blockOf, type Reader } from "./reader.ts"

/**
 * One contract read.
 *
 * @internal
 */
export interface Parameters<A extends Abi, F extends ContractFunctionName<A, "pure" | "view">> {
  readonly address: Address
  readonly abi: A
  readonly functionName: F
  readonly args?: ContractFunctionArgs<A, "pure" | "view", F> | undefined
}

type Return<A extends Abi, F extends ContractFunctionName<A, "pure" | "view">> = ContractFunctionReturnType<
  A,
  "pure" | "view",
  F
>

const attempt = <const A extends Abi, F extends ContractFunctionName<A, "pure" | "view">>(
  reader: Reader,
  parameters: Parameters<A, F>
): Effect.Effect<Return<A, F>, ReadFailure> => {
  const args = (parameters.args ?? []) as ReadonlyArray<unknown>
  // Chains without Multicall3, such as a bare devnet, read one call at a time.
  const batcher = reader.client.chain?.contracts?.multicall3 !== undefined
    ? stateOf(reader.awakened).batcherOf(reader.chainId)
    : undefined

  // viem relates a runtime ABI to its function only through these overloads; the parameters checked it already.
  if (batcher === undefined) {
    return Effect.tryPromise({
      try: () =>
        viemReadContract(reader.client, {
          address: parameters.address,
          abi: parameters.abi as Abi,
          functionName: parameters.functionName,
          args,
          ...blockOf(reader)
        }) as Promise<Return<A, F>>,
      catch: (cause) => new ReadFailure({ cause })
    })
  }

  const request = new ContractRead({
    address: parameters.address,
    abi: parameters.abi,
    functionName: parameters.functionName,
    args,
    callData: encodeFunctionData({ abi: parameters.abi as Abi, functionName: parameters.functionName, args } as never),
    blockNumber: reader.blockNumber,
    blockTag: reader.blockTag
  })

  return Effect.request(request, batcher) as Effect.Effect<Return<A, F>, ReadFailure>
}

/**
 * Reads a contract, batched into one multicall with the reads made in the same tick unless the client turns batching
 * off. It succeeds with `undefined` when the call reverts, such as `VERSION` on an account that is not a Safe. Other
 * failures are Awakened errors.
 *
 * @internal
 */
export const readContractOrUndefined = <const A extends Abi, F extends ContractFunctionName<A, "pure" | "view">>(
  reader: Reader,
  parameters: Parameters<A, F>
): Effect.Effect<Return<A, F> | undefined, AwakenedError.AwakenedError> =>
  attempt(reader, parameters).pipe(
    Effect.catchIf((failure) => isRevert(failure.cause), () => Effect.undefined),
    Effect.mapError((failure) =>
      fromViem(failure.cause, {
        ...reader.context,
        contract: parameters.address,
        functionName: parameters.functionName
      })
    )
  )

/**
 * An `eth_call` with raw calldata, outside the batch.
 *
 * @internal
 */
export const call = (
  reader: Reader,
  options: { readonly to: Address; readonly data: Hex }
): Effect.Effect<Hex | undefined, ReadFailure> =>
  Effect.tryPromise({
    // The signal fires when the read is interrupted, and cancels the request in flight.
    try: (signal) =>
      viemCall(reader.client, { to: options.to, data: options.data, requestOptions: { signal }, ...blockOf(reader) }),
    catch: (cause) => new ReadFailure({ cause })
  }).pipe(Effect.map((result) => result.data))
