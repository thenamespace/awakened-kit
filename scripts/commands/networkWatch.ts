import { Array as Arr, Console, Effect, Path, Schedule, Schema } from "effect"
import { Command } from "effect/cli"
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http"

import { CheckFailed, SetupError, ToolFailed } from "../errors.ts"
import { implementations } from "../networkWatch/implementations.ts"

/** The contracts of one chain, and the public RPC the SDK reads them through by default. */
export interface Network {
  readonly name: string
  readonly chainId: number
  readonly rpcUrl: string
  readonly contracts: Readonly<Record<string, string>>
}

// Where a proxy keeps the address of its code (ERC-1967).
const implementationSlot = "0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc"

const Answer = Schema.Struct({ result: Schema.String })

const ask = Effect.fn("networkWatch.ask")(
  function*(rpcUrl: string, method: string, params: ReadonlyArray<string>) {
    const { result } = yield* HttpClientRequest.post(rpcUrl).pipe(
      HttpClientRequest.bodyJsonUnsafe({ jsonrpc: "2.0", id: 1, method, params }),
      HttpClient.execute,
      Effect.flatMap(HttpClientResponse.filterStatusOk),
      Effect.flatMap(HttpClientResponse.schemaBodyJson(Answer)),
      Effect.mapError((cause) => ToolFailed.make({ tool: `${method} at ${rpcUrl}`, output: String(cause) }))
    )

    return result
  },
  // Public RPCs limit how often they answer.
  Effect.retry({ times: 4, schedule: Schedule.exponential("1 second") })
)

/**
 * What changed on a chain since the SDK was checked against it: another chain behind the RPC, a contract that is gone, or
 * code that its owner replaced.
 */
export const networkProblems = Effect.fn("networkProblems")(function*(
  { chainId, contracts, name, rpcUrl }: Network,
  known: Readonly<Record<string, string>>
) {
  const answered = Number(yield* ask(rpcUrl, "eth_chainId", []))
  if (answered !== chainId) return [`${name}: ${rpcUrl} is chain ${answered}, not ${chainId}`]

  const found = yield* Effect.forEach(Object.entries(contracts), ([contract, address]) =>
    Effect.gen(function*() {
      if ((yield* ask(rpcUrl, "eth_getCode", [address, "latest"])) === "0x") {
        return [`${name}: nothing is deployed at ${contract} ${address}`]
      }
      const word = yield* ask(rpcUrl, "eth_getStorageAt", [address, implementationSlot, "latest"])
      const now = `0x${word.slice(-40).toLowerCase()}`
      const before = known[contract] ?? `0x${"0".repeat(40)}`

      return now === before ? [] : [`${name}: ${contract} ${address} runs ${now} now, and ran ${before}`]
    }), { concurrency: 3 })

  return Arr.flatten(found)
})

const Deployments = Schema.Array(
  Schema.Struct({
    name: Schema.String,
    chainId: Schema.Number,
    contracts: Schema.Record(Schema.String, Schema.String)
  })
)
const Chain = Schema.Struct({
  rpcUrls: Schema.Struct({ default: Schema.Struct({ http: Schema.NonEmptyArray(Schema.String) }) })
})

// The source itself, so that the watch follows every address and RPC the SDK ships.
const networks = Effect.gen(function*() {
  const path = yield* Path.Path
  const load = (file: string) => Effect.tryPromise(() => import(path.resolve("packages/sdk/src", file)))
  const { list } = yield* load("Deployments.ts")
  const { routes } = yield* load("internal/awakened/chains.ts")
  // No chain has this ID, so every answer is a default.
  const { chainOf } = routes({ chain: { id: 0 } }, {})

  return yield* Effect.forEach(yield* Schema.decodeUnknownEffect(Deployments)(list()), (deployment) =>
    Effect.map(
      Schema.decodeUnknownEffect(Chain)(chainOf(deployment.chainId)),
      ({ rpcUrls }): Network => ({ ...deployment, rpcUrl: rpcUrls.default.http[0] })
    ))
}).pipe(Effect.mapError((cause) => SetupError.make({ message: `the SDK's deployments: ${String(cause)}` })))

/** `network-watch`: checks the contracts the SDK ships addresses of, on the real chains. */
export const networkWatch = Command.make("network-watch", {}, () =>
  Effect.gen(function*() {
    const found = yield* Effect.forEach(
      yield* networks,
      (network) => networkProblems(network, implementations[network.name] ?? {}),
      { concurrency: "unbounded" }
    )
    const problems = Arr.flatten(found)
    if (problems.length > 0) return yield* CheckFailed.make({ check: "network-watch", problems })

    yield* Console.log("network-watch: ok")
  })).pipe(Command.withDescription("Check that the contracts the SDK uses are still there, and run the same code"))
