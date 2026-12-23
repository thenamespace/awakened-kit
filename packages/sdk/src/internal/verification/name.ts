import * as Effect from "effect/Effect"
import { type Address, isAddress, isAddressEqual } from "viem"

import type * as AgentError from "../../AgentError.ts"
import type * as Verification from "../../Verification.ts"
import type { ReadError } from "../errors/fromViem.ts"
import { ensContext, isConfirmed, readAddress } from "../name/ens.ts"
import { ensNameOf } from "../name/get.ts"
import { coinTypeOf } from "../name/records.ts"
import type { NftContext } from "../nft/reader.ts"
import { check, failed, type Finding, passed, skipped, warning } from "./check.ts"
import type { FileRead } from "./identity.ts"

const noName = skipped("The agent has no name.")

/**
 * The checks of the name: the one the app gave, or the one in the agent's file.
 *
 * @internal
 */
export const nameChecks = (
  context: NftContext,
  options: {
    readonly agentId: bigint
    readonly given: string | undefined
    readonly file: FileRead
    readonly wallet: Effect.Effect<Address | null, ReadError>
  }
): ReadonlyArray<Effect.Effect<Verification.Check>> => {
  const { agentId, file, given, wallet } = options
  const claimed = Effect.flatMap(
    file,
    (file) => file === null ? Effect.succeed(null) : ensNameOf(file, context.reader.context)
  ).pipe(
    // What cannot be read as a file says no name.
    Effect.catchReason("AgentError", "FileInvalid", () => Effect.succeed(null))
  )
  const withName = (
    find: (name: string) => Effect.Effect<Finding, AgentError.AgentError | ReadError>
  ): Effect.Effect<Finding, AgentError.AgentError | ReadError> =>
    Effect.flatMap(
      given === undefined ? claimed : Effect.succeed(given),
      (name) => name === null ? Effect.succeed(noName) : find(name)
    )

  return [
    check(
      "name.record",
      withName((name) =>
        Effect.map(isConfirmed(context, agentId, name), (isConfirmed) =>
          isConfirmed
            ? passed(`${name} confirms the agent.`)
            : failed(`${name} does not confirm the agent. Do not show the name.`))
      )
    ),
    check(
      "name.address",
      withName(Effect.fnUntraced(function*(name) {
        const expected = yield* wallet
        if (expected === null) return skipped("The NFT has no wallet a name can point to.")

        const ens = yield* Effect.fromResult(ensContext(context))
        const address = yield* readAddress(ens, name, coinTypeOf(context.nft.chainId))
        if (address === null) return skipped(`${name} has no address on the NFT's chain.`)

        return isAddress(address, { strict: false }) && isAddressEqual(address, expected)
          ? passed(`${name} points to the NFT's wallet.`)
          : warning(`${name} points to ${address}, not to the NFT's wallet.`)
      }))
    ),
    check(
      "name.claimed",
      given === undefined
        ? Effect.map(claimed, (name) => name === null ? noName : passed(`The agent's file has the name ${name}.`))
        : Effect.map(claimed, (name) =>
          name === given
            ? passed(`The agent's file has the name ${name}.`)
            : warning(`The agent's file does not have the name ${given}.`))
    )
  ]
}
