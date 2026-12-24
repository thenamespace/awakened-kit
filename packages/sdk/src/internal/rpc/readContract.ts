import * as Effect from "effect/Effect"
import {
  type Abi,
  type Address,
  type ContractFunctionArgs,
  type ContractFunctionName,
  type ContractFunctionReturnType,
  encodeFunctionData,
  type Hex,
  multicall3Abi
} from "viem"
import { call as viemCall, getBalance, getBlock, readContract as viemReadContract } from "viem/actions"

import { stateOf } from "../awakened/awakened.ts"
import { fromRead, isRevert, isUnreadable, type ReadError } from "../errors/fromViem.ts"
import { ContractRead, isExhausted, ReadFailure } from "./batch.ts"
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

const translate = (reader: Reader, contract: Address, functionName: string) => (failure: ReadFailure) =>
  fromRead(failure.cause, { ...reader.context, contract, functionName })

/**
 * Reads a contract, batched into one multicall with the reads made in the same tick unless the client turns batching
 * off. Failures are Awakened errors.
 *
 * @internal
 */
export const readContract = <const A extends Abi, F extends ContractFunctionName<A, "pure" | "view">>(
  reader: Reader,
  parameters: Parameters<A, F>
): Effect.Effect<Return<A, F>, ReadError> =>
  Effect.mapError(attempt(reader, parameters), translate(reader, parameters.address, parameters.functionName))

/**
 * `readContract` that succeeds with `undefined` when the call reverts, such as `VERSION` on an account that is not a
 * Safe. Other failures still fail.
 *
 * @internal
 */
export const readContractOrUndefined = <const A extends Abi, F extends ContractFunctionName<A, "pure" | "view">>(
  reader: Reader,
  parameters: Parameters<A, F>
): Effect.Effect<Return<A, F> | undefined, ReadError> =>
  attempt(reader, parameters).pipe(
    Effect.catchIf((failure) => isRevert(failure.cause), () => Effect.undefined),
    Effect.mapError(translate(reader, parameters.address, parameters.functionName))
  )

/**
 * `readContractOrUndefined` for an address that may be no contract, or another one than expected: `undefined` too when
 * it answers with nothing, with something that is not the function's type, or never ends.
 *
 * @internal
 */
export const probeContract = <const A extends Abi, F extends ContractFunctionName<A, "pure" | "view">>(
  reader: Reader,
  parameters: Parameters<A, F>
): Effect.Effect<Return<A, F> | undefined, ReadError> =>
  attempt(reader, parameters).pipe(
    Effect.catchIf(
      ({ cause }) => isRevert(cause) || isUnreadable(cause) || isExhausted(cause),
      () => Effect.undefined
    ),
    Effect.mapError(translate(reader, parameters.address, parameters.functionName))
  )

/**
 * An `eth_call` with raw calldata, outside the batch, from `from` when given. With `isShared`, the same calls at the same time
 * are one request, which no reader that is interrupted can cancel.
 *
 * @internal
 */
export const call = (
  reader: Reader,
  options: {
    readonly to: Address
    readonly data: Hex
    readonly from?: Address | undefined
    readonly isShared?: boolean | undefined
  }
): Effect.Effect<Hex | undefined, ReadFailure> =>
  Effect.tryPromise({
    // The signal fires when the read is interrupted, and cancels the request in flight.
    try: (signal) =>
      viemCall(reader.client, {
        account: options.from,
        to: options.to,
        data: options.data,
        requestOptions: options.isShared === true ? { dedupe: true } : { signal },
        ...blockOf(reader)
      }),
    catch: (cause) => new ReadFailure({ cause })
  }).pipe(Effect.map((result) => result.data))

/**
 * The timestamp of the block a read runs at, so a deadline follows chain time. With Multicall3 it joins the batch of the
 * other reads.
 *
 * @internal
 */
export const blockTimestamp = (reader: Reader): Effect.Effect<bigint, ReadError> => {
  const multicall3 = reader.client.chain?.contracts?.multicall3?.address
  if (multicall3 !== undefined) {
    return readContract(reader, { address: multicall3, abi: multicall3Abi, functionName: "getCurrentBlockTimestamp" })
  }

  return Effect.tryPromise({
    try: () => getBlock(reader.client, blockOf(reader)),
    catch: (cause) => fromRead(cause, { ...reader.context, functionName: "eth_getBlockByNumber" })
  }).pipe(Effect.map((block) => block.timestamp))
}

/**
 * What an account has of the chain's own currency.
 *
 * @internal
 */
export const nativeBalance = (reader: Reader, address: Address): Effect.Effect<bigint, ReadError> => {
  const multicall3 = reader.client.chain?.contracts?.multicall3?.address
  if (multicall3 !== undefined) {
    return readContract(reader, {
      address: multicall3,
      abi: multicall3Abi,
      functionName: "getEthBalance",
      args: [address]
    })
  }

  return Effect.tryPromise({
    try: () => getBalance(reader.client, { address, ...blockOf(reader) }),
    catch: (cause) => fromRead(cause, { ...reader.context, functionName: "eth_getBalance" })
  })
}
