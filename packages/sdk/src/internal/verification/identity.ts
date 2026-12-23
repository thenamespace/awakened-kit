import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"

import type * as AgentError from "../../AgentError.ts"
import type * as AgentFile from "../../AgentFile.ts"
import type * as IndexerError from "../../IndexerError.ts"
import type * as Verification from "../../Verification.ts"
import { agentRegistryOf, fileType } from "../agentFile/agentFile.ts"
import type { ReadError } from "../errors/fromViem.ts"
import type { BoundAgent } from "../identity/find.ts"
import type { NftContext } from "../nft/reader.ts"
import { check, passed, skipped, warning } from "./check.ts"

/**
 * An agent's file, read once for every check that needs it. `null` when the agent has none.
 *
 * @internal
 */
export type FileRead = Effect.Effect<AgentFile.AgentFile | null, AgentError.AgentError | ReadError>

/** @internal */
export const uniqueCheck = (
  agentId: bigint,
  agents: Effect.Effect<ReadonlyArray<BoundAgent>, IndexerError.IndexerError | ReadError>
): Effect.Effect<Verification.Check> =>
  check(
    "identity.unique",
    Effect.map(agents, (agents) => {
      const others = Arr.filter(Arr.map(agents, (agent) => agent.agentId), (other) => other !== agentId)

      return others.length === 0
        ? passed("The NFT has one agent.")
        : warning(`The NFT has other agents too: ${Arr.join(Arr.map(others, String), ", ")}.`)
    })
  )

const noFile = skipped("The agent has no file.")

/** @internal */
export const fileCheck = (file: FileRead): Effect.Effect<Verification.Check> =>
  check(
    "identity.file",
    Effect.map(file, (file) =>
      file === null
        ? noFile
        : file.type === fileType
        ? passed("The agent's file loads.")
        : warning("The agent's file does not have the `type` of ERC-8004.")).pipe(
        Effect.catchReason("AgentError", "FileInvalid", (_, error) => Effect.succeed(warning(error.shortMessage)))
      )
  )

/** @internal */
export const registrationCheck = (
  { contracts, nft }: NftContext,
  agentId: bigint,
  file: FileRead
): Effect.Effect<Verification.Check> => {
  const registry = agentRegistryOf(nft.chainId, contracts.identityRegistry).toLowerCase()

  return check(
    "identity.registration",
    Effect.map(file, (file) => {
      if (file === null) return noFile

      const isNamed = Arr.some(
        file.registrations ?? [],
        (registration) =>
          `${registration.agentId}` === `${agentId}` && registration.agentRegistry.toLowerCase() === registry
      )

      return isNamed
        ? passed("The agent's file names this agent.")
        : warning("The agent's file does not name this agent, so it can be another agent's.")
    }).pipe(
      Effect.catchReason(
        "AgentError",
        "FileInvalid",
        () => Effect.succeed(skipped("The agent's file is not readable."))
      )
    )
  )
}
