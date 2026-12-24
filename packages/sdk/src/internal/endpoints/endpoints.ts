import * as Arr from "effect/Array"
import * as Result from "effect/Result"

import type * as AgentFile from "../../AgentFile.ts"
import type * as AwakenedError from "../../AwakenedError.ts"
import type * as Endpoints from "../../Endpoints.ts"
import type * as InputError from "../../InputError.ts"
import { invalidArgument } from "../errors/invalidArgument.ts"

// The name ERC-8004's file has for each kind.
const serviceNames = { mcp: "MCP", a2a: "A2A", web: "web" } as const satisfies Record<Endpoints.Kind, string>

const kinds: ReadonlyArray<Endpoints.Kind> = ["mcp", "a2a", "web"]

/**
 * The text records of ENSIP-26.
 *
 * @internal
 */
export const contextKey = "agent-context"

/** @internal */
export const endpointKey = (kind: Endpoints.Kind): string => `agent-endpoint[${kind}]`

// An app shows the text it was given. `URL` drops line breaks and spaces from it, takes `\` for `/`, and keeps characters that
// show nothing or turn the text around.
const isWritten = (url: string) => !/[\s\p{Cc}\p{Cf}\\]/u.test(url)

/**
 * Whether an app can open the URL. One with a password in it is refused: it hides the domain it goes to.
 *
 * @internal
 */
export const isEndpointUrl = (url: string, allowLocal = false): boolean => {
  if (!isWritten(url) || !URL.canParse(url)) return false

  const parsed = new URL(url)
  if (parsed.username !== "" || parsed.password !== "") return false

  return parsed.protocol === "https:"
    || (allowLocal && parsed.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname))
}

/**
 * The endpoints an app gave, each with its kind, once all of them are good.
 *
 * @internal
 */
export const checked = (
  endpoints: Endpoints.Endpoints,
  context: AwakenedError.Context,
  allowLocal = false
): Result.Result<ReadonlyArray<readonly [Endpoints.Kind, string]>, InputError.InputError> => {
  const given = Arr.flatMap(kinds, (kind) => {
    const url = endpoints[kind]

    return url === undefined ? [] : [[kind, url] as const]
  })
  const wrong = given.find(([, url]) => !isEndpointUrl(url, allowLocal))

  return wrong === undefined
    ? Result.succeed(given)
    : Result.fail(invalidArgument(`endpoints.${wrong[0]}`, wrong[1], "it is no https: URL", context))
}

/** @internal */
export const toServices = (
  endpoints: Endpoints.Endpoints,
  options: Endpoints.toServices.Options = {}
): Result.Result<ReadonlyArray<AgentFile.Service>, InputError.InputError> =>
  Result.map(
    checked(endpoints, { operation: "Endpoints.toServices" }, options.allowLocal),
    Arr.map(([kind, endpoint]) => ({ name: serviceNames[kind], endpoint }))
  )

/**
 * The endpoints in an agent's file: the first good one of each kind.
 *
 * @internal
 */
export const inFile = ({ services = [] }: AgentFile.AgentFile): Endpoints.Endpoints =>
  Object.fromEntries(Arr.flatMap(kinds, (kind) => {
    const service = services.find(({ endpoint, name }) => name.toLowerCase() === kind && isEndpointUrl(endpoint))

    return service === undefined ? [] : [[kind, service.endpoint]]
  }))

/**
 * What the file and the name have together: once where they agree, and twice where they differ.
 *
 * @internal
 */
export const merge = (
  file: Endpoints.Endpoints,
  name: Endpoints.Endpoints
): ReadonlyArray<Endpoints.Endpoint> =>
  Arr.flatMap(kinds, (kind): ReadonlyArray<Endpoints.Endpoint> => {
    const [fromFile, fromName] = [file[kind], name[kind]]
    if (fromFile !== undefined && fromFile === fromName) return [{ kind, url: fromFile, source: "both" }]

    return [
      ...(fromFile === undefined ? [] : [{ kind, url: fromFile, source: "file" as const }]),
      ...(fromName === undefined ? [] : [{ kind, url: fromName, source: "name" as const }])
    ]
  })

/**
 * The text records for what an app gave.
 *
 * @internal
 */
export const textsOf = (
  given: { readonly endpoints?: Endpoints.Endpoints | undefined; readonly context?: string | undefined },
  where: AwakenedError.Context
): Result.Result<Readonly<Record<string, string>>, InputError.InputError> =>
  Result.map(checked(given.endpoints ?? {}, where), (endpoints) => ({
    ...Object.fromEntries(Arr.map(endpoints, ([kind, url]) => [endpointKey(kind), url])),
    ...(given.context === undefined ? {} : { [contextKey]: given.context })
  }))
