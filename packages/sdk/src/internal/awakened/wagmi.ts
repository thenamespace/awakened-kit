import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import * as Option from "effect/Option"
import * as Predicate from "effect/Predicate"
import * as Rec from "effect/Record"
import * as Result from "effect/Result"
import { custom } from "viem"
import { getConnectorClient, getPublicClient, switchChain } from "wagmi/actions"

import type * as Awakened from "../../Awakened.ts"
import * as ConfigError from "../../ConfigError.ts"
import * as Deployments from "../../Deployments.ts"
import { fromViem } from "../errors/fromViem.ts"
import { run } from "../run.ts"
import { make } from "./awakened.ts"

// Named from `wagmi/actions`, not imported from `wagmi`: that entry is wagmi's React layer, whose declarations load
// React and TanStack Query types and fail to type-check against current TanStack Query releases.
type Config = Parameters<typeof getPublicClient>[0]

/**
 * Options of `Wagmi.fromConfig`: those of `Awakened.make`, with the chain and the wallet taken from wagmi.
 *
 * @internal
 */
export interface FromConfigOptions extends Omit<Awakened.Awakened.Options, "chain" | "wallet"> {
  readonly chainId?: number | undefined
}

// The connected wallet, on `target` when it may switch: wagmi switches only to chains of its config, and updates its
// own state when it does. Without a connection there is no wallet, which writes report as `WalletNotConfigured`.
const walletOn = Effect.fnUntraced(function*(config: Config, target: number, autoSwitch: boolean) {
  const context = { chainId: target, operation: "Wagmi.fromConfig" }
  const connected = yield* Effect.tryPromise({
    // wagmi 2 and 3 both reject with `ConnectorNotConnectedError` while no wallet is connected.
    try: () =>
      getConnectorClient(config).catch((error: unknown) =>
        Predicate.hasProperty(error, "name") && error.name === "ConnectorNotConnectedError"
          ? undefined
          : Promise.reject(error)
      ),
    catch: (error) => fromViem(error, context)
  })
  if (connected === undefined || !autoSwitch || connected.chain.id === target) return connected
  if (!Arr.some(config.chains, ({ id }) => id === target)) {
    return yield* new ConfigError.ConfigError({
      reason: new ConfigError.ChainNotConfigured({
        chainId: target,
        detail: "add the chain to the wagmi config so the wallet can switch to it and sign there"
      }),
      ...context
    })
  }

  yield* Effect.tryPromise({
    try: () => switchChain(config, { chainId: target }),
    catch: (error) => fromViem(error, context)
  })

  return yield* Effect.tryPromise({
    try: () => getConnectorClient(config, { chainId: target }),
    catch: (error) => fromViem(error, context)
  })
})

/**
 * A client over a wagmi config: reads through wagmi's clients, and writes with the wallet connected when they run.
 *
 * @internal
 */
export const fromConfig = (
  config: Config,
  options: FromConfigOptions = {}
): Result.Result<Awakened.Awakened, ConfigError.ConfigError> => {
  const { chainId: _chainId, switchChain: autoSwitch = true, ...makeOptions } = options
  const configured = Arr.map(config.chains, ({ id }) => id)
  const isDeployed = (id: number) =>
    options.deployments?.[id] !== undefined || Deployments.get({ chainId: id }) !== undefined
  // The main chain: the one asked for, Ethereum when the app has it, or the first one with a deployment.
  const chainId = options.chainId ??
    (Arr.contains(configured, 1) ? 1 : Option.getOrUndefined(Arr.findFirst(configured, isDeployed)))
  const chain = Arr.findFirst(config.chains, ({ id }) => id === chainId)
  const publicClient = chainId === undefined ? undefined : getPublicClient(config, { chainId })
  if (chainId === undefined || Option.isNone(chain) || publicClient === undefined) {
    return Result.fail(
      new ConfigError.ConfigError({
        reason: new ConfigError.UnknownChain({
          chainId: chainId ?? configured[0] ?? 0,
          detail:
            "add Ethereum, Base, Robinhood Chain or Sepolia and its transport to the wagmi config, or pass `deployments`"
        }),
        operation: "Wagmi.fromConfig"
      })
    )
  }

  // Every chain of the wagmi config is read through wagmi's own client for it.
  const transports = Rec.fromEntries(Arr.flatMap(configured, (id) => {
    const client = getPublicClient(config, { chainId: id })

    return client === undefined ? [] : [[`${id}`, custom({ request: client.request })] as const]
  }))

  return make({
    pollingInterval: publicClient.pollingInterval,
    ...makeOptions,
    chain: chain.value,
    transports: { ...transports, ...makeOptions.transports },
    // `run` is the SDK's run boundary: the client takes a wallet getter as a Promise function.
    wallet: (target) => run(walletOn(config, target, autoSwitch)),
    switchChain: autoSwitch
  }, {
    // The connected account, read on each call, so `Awakened.cacheKey` follows wagmi's account switches.
    currentAccount: () => {
      const { connections, current } = config.state

      return current === null ? undefined : connections.get(current)?.accounts[0]
    }
  })
}
