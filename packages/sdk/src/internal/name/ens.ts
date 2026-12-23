import * as Effect from "effect/Effect"
import * as Result from "effect/Result"
import type { Address } from "viem"
import { getEnsAddress, getEnsText } from "viem/ens"

import type * as AwakenedError from "../../AwakenedError.ts"
import * as ConfigError from "../../ConfigError.ts"
import type * as Deployments from "../../Deployments.ts"
import { deploymentOf } from "../awakened/awakened.ts"
import { fromViem, revertNameOf } from "../errors/fromViem.ts"
import type { NftContext } from "../nft/reader.ts"
import { ReadFailure } from "../rpc/batch.ts"
import { blockOf, on, type Reader } from "../rpc/reader.ts"
import { confirmationKey } from "./records.ts"

/**
 * Reads on the chain names live on, and the ENS contracts there.
 *
 * @internal
 */
export interface EnsContext {
  readonly reader: Reader
  readonly contracts: Deployments.Contracts
  readonly universalResolver: Address
}

/**
 * Where the names of an NFT's agent live: Ethereum, or the NFT's own chain when its deployment has ENS, as on a testnet.
 *
 * @internal
 */
export const ensContext = (
  { contracts, nft, reader }: NftContext
): Result.Result<EnsContext, ConfigError.ConfigError> =>
  Result.gen(function*() {
    const chainId = contracts.universalResolver === undefined ? 1 : nft.chainId
    const deployment = yield* deploymentOf(reader.awakened, chainId)
    const ens = yield* on(reader, chainId)
    const { universalResolver } = deployment.contracts
    if (universalResolver === undefined) {
      return yield* Result.fail(
        new ConfigError.ConfigError({
          reason: new ConfigError.UnsupportedOnDeployment({ feature: "ENS" }),
          ...ens.context
        })
      )
    }

    return { reader: ens, contracts: deployment.contracts, universalResolver }
  })

// The name has no resolver, or one without text records: there is no record. A gateway that failed is not among them,
// because the record may exist.
const withoutRecord = ["ResolverNotFound", "ResolverNotContract", "UnsupportedResolverProfile", "ResolverError"]

const isWithoutRecord = (error: unknown): boolean => withoutRecord.includes(revertNameOf(error) ?? "")

const readRecord = <A>(
  { reader, universalResolver }: EnsContext,
  read: (options: { readonly universalResolverAddress: Address; readonly strict: true }) => Promise<A | null>
): Effect.Effect<A | null, AwakenedError.AwakenedError> =>
  Effect.tryPromise({
    try: () => read({ universalResolverAddress: universalResolver, strict: true, ...blockOf(reader) }),
    catch: (cause) => new ReadFailure({ cause })
  }).pipe(
    Effect.catchIf(({ cause }) => isWithoutRecord(cause), () => Effect.succeed(null)),
    Effect.mapError(({ cause }) =>
      fromViem(cause, { ...reader.context, contract: universalResolver, functionName: "resolve" })
    )
  )

/**
 * A text record of a name, or `null` without one.
 *
 * @internal
 */
export const readText = (
  ens: EnsContext,
  name: string,
  key: string
): Effect.Effect<string | null, AwakenedError.AwakenedError> =>
  readRecord(ens, (options) => getEnsText(ens.reader.client, { name, key, ...options }))

/**
 * An address record of a name, or `null` without one.
 *
 * @internal
 */
export const readAddress = (
  ens: EnsContext,
  name: string,
  coinType: number
): Effect.Effect<string | null, AwakenedError.AwakenedError> =>
  readRecord(ens, (options) => getEnsAddress(ens.reader.client, { name, coinType: BigInt(coinType), ...options }))

/**
 * Whether the name confirms the agent (ENSIP-25): it has a text record for it, with any value.
 *
 * @internal
 */
export const isConfirmed = Effect.fnUntraced(function*(
  context: NftContext,
  agentId: bigint,
  name: string
): Effect.fn.Return<boolean, AwakenedError.AwakenedError> {
  const ens = yield* Effect.fromResult(ensContext(context))

  return (yield* readText(ens, name, confirmationKey(context, agentId))) !== null
})
