import * as Arr from "effect/Array"
import * as Base64 from "effect/encoding/Base64"
import * as Predicate from "effect/Predicate"
import * as Result from "effect/Result"
import * as Schema from "effect/Schema"
import type { Address } from "viem"

import * as AgentError from "../../AgentError.ts"
import type * as AgentFile from "../../AgentFile.ts"
import * as Deployments from "../../Deployments.ts"

/**
 * What the `type` of an agent's file says.
 *
 * @internal
 */
export const fileType = "https://eips.ethereum.org/EIPS/eip-8004#registration-v1"

// Only the fields the SDK reads, each optional: files in use leave some out, and carry many of their own.
const Known = Schema.Struct({
  type: Schema.optional(Schema.String),
  name: Schema.optional(Schema.String),
  description: Schema.optional(Schema.String),
  image: Schema.optional(Schema.String),
  services: Schema.optional(
    Schema.Array(
      Schema.Struct({ name: Schema.String, endpoint: Schema.String, version: Schema.optional(Schema.String) })
    )
  ),
  registrations: Schema.optional(
    Schema.Array(
      Schema.Struct({
        agentId: Schema.Union([Schema.Number, Schema.String, Schema.Null]),
        agentRegistry: Schema.String
      })
    )
  ),
  active: Schema.optional(Schema.Boolean),
  x402Support: Schema.optional(Schema.Boolean),
  supportedTrust: Schema.optional(Schema.Array(Schema.String))
})
const check = Schema.decodeUnknownResult(Known)
const decodeJson = Schema.decodeUnknownResult(Schema.fromJsonString(Schema.Unknown))

/**
 * The form the ERC-8004 file writes a registry in: `eip155:<chainId>:<registry>` (CAIP-10).
 *
 * @internal
 */
export const agentRegistryOf = (chainId: number, registry: Address): string => `eip155:${chainId}:${registry}`

/** @internal */
export const make = (options: AgentFile.make.Options): AgentFile.AgentFile => {
  const { agent, description, ensName, image, name, services = [], supportedTrust, ...rest } = options

  return {
    type: fileType,
    name,
    description,
    image,
    services: ensName === undefined
      ? services
      : Arr.append(services, { name: "ENS", endpoint: ensName, version: "v1" }),
    active: rest.active ?? true,
    x402Support: rest.x402Support ?? false,
    registrations: agent === undefined ? [] : [{
      // The standard writes a JSON number, which is exact only up to 2^53.
      agentId: agent.agentId <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(agent.agentId) : `${agent.agentId}`,
      agentRegistry: agentRegistryOf(
        agent.chainId,
        agent.identityRegistry ?? (Deployments.get(agent) ?? Deployments.ethereum).contracts.identityRegistry
      )
    }],
    ...(supportedTrust === undefined ? {} : { supportedTrust })
  }
}

const invalid = (detail: string, cause?: unknown) =>
  Result.fail(
    new AgentError.AgentError({ reason: new AgentError.FileInvalid({ detail, cause }), operation: "AgentFile.parse" })
  )

/** @internal */
export const parse = (input: unknown): Result.Result<AgentFile.AgentFile, AgentError.AgentError> => {
  const json = Predicate.isString(input) ? decodeJson(input) : Result.succeed(input)
  if (Result.isFailure(json)) return invalid("it is not JSON", json.failure)

  const file = json.success
  if (!Predicate.isObject(file)) return invalid("it is not a JSON object")

  const checked = check(file)

  // The file itself, not what the schema copied: every field it has beside the known ones stays.
  return Result.isSuccess(checked)
    ? Result.succeed(file as AgentFile.AgentFile)
    : invalid(checked.failure.message, checked.failure)
}

/** @internal */
export const toDataUrl = (file: AgentFile.AgentFile): string =>
  `data:application/json;base64,${Base64.encode(JSON.stringify(file))}`
