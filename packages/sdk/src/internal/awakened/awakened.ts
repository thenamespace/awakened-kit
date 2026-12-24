import * as Effect from "effect/Effect"
import * as Inspectable from "effect/Inspectable"
import * as Pipeable from "effect/Pipeable"
import * as Predicate from "effect/Predicate"
import * as Rec from "effect/Record"
import type * as RequestResolver from "effect/RequestResolver"
import * as Result from "effect/Result"
import * as Str from "effect/String"
import { type Account, type Address, type Chain, createClient, custom } from "viem"

import type * as Awakened from "../../Awakened.ts"
import * as ConfigError from "../../ConfigError.ts"
import * as Deployments from "../../Deployments.ts"
import type { CallError } from "../errors/fromViem.ts"
import { ccipRequest } from "../http/ccip.ts"
import { type ContractRead, makeResolver } from "../rpc/batch.ts"
import { routes } from "./chains.ts"
import * as config from "./config.ts"
import { addressOf, asClient, type WalletClient, walletOn } from "./wallet.ts"

// The public interface declares the same key (`Awakened.ts`).
const TypeId = "~@awakened-fun/sdk/Awakened" as const

/**
 * What a client keeps besides its public fields.
 *
 * @internal
 */
export interface State {
  /** The read client of a chain, built on first use; `undefined` when the SDK cannot reach the chain. */
  readonly clientOf: (chainId: number) => Awakened.ViemClient | undefined
  /** The wallet that signs on a chain, on whatever chain it is; `undefined` without one. */
  readonly walletOn: (chainId: number) => Effect.Effect<WalletClient | undefined, CallError>
  /** The definition of a chain the SDK knows: the client's own, or one it has a public RPC for. */
  readonly chainOf: (chainId: number) => Chain | undefined
  /** Whether writes ask the wallet to switch chains (`switchChain`). */
  readonly switchChain: boolean
  /** The configured signer: a local account, an address, or `undefined` for the wallet's own. */
  readonly signer: Account | Address | undefined
  /**
   * The signer's address now: the configured signer's, else the wallet's account. A wallet getter is only known once
   * a write asked it, so this is the account of the wallet it returned last.
   */
  readonly currentAccount: () => Address | undefined
  /** The multicall batcher of a chain, built with its read client; `undefined` with batching off. */
  readonly batcherOf: (chainId: number) => RequestResolver.RequestResolver<ContractRead> | undefined
}

// Kept beside the value, not on it, so inspection and spreading never show clients or accounts.
const states = new WeakMap<Awakened.Awakened, State>()

const Proto = {
  ...Pipeable.Prototype,
  ...Inspectable.BaseProto,
  [TypeId]: TypeId,
  toJSON(this: Awakened.Awakened) {
    return { _id: "Awakened", chain: this.chain, account: this.account }
  }
}

/** @internal */
export const isAwakened = (u: unknown): u is Awakened.Awakened => Predicate.hasProperty(u, TypeId)

/**
 * The state of a client. Every `Awakened` value comes from `make`, which registers it.
 *
 * @internal
 */
export const stateOf = (awakened: Awakened.Awakened): State => {
  const state = states.get(awakened)
  if (state === undefined) throw new Error("@awakened-fun/sdk: the client was not made by Awakened.make")

  return state
}

const builtIn: Readonly<Record<number, Deployments.Deployment>> = Rec.fromIterableWith(
  Deployments.list(),
  (deployment) => [`${deployment.chainId}`, deployment]
)

const configError = (reason: ConfigError.Reason, chainId: number) =>
  Result.fail(new ConfigError.ConfigError({ reason, operation: "Awakened.make", chainId }))

/**
 * Makes a client. An adapter's `currentAccount` is the signer's account whenever none is configured, read on each use
 * (`awakened.account`, `cacheKey`), for wallets that know their account before a write asks them, such as a wagmi
 * connection.
 *
 * @internal
 */
export const make = (
  options: Awakened.Awakened.Options,
  adapter?: { readonly currentAccount?: (() => Address | undefined) | undefined } | undefined
): Result.Result<Awakened.Awakened, ConfigError.ConfigError> => {
  const chainId = options.chain.id
  const deployments = Object.freeze({ ...builtIn, ...options.deployments })
  if (deployments[chainId] === undefined) return configError(new ConfigError.UnknownChain({ chainId }), chainId)

  for (const [key, deployment] of Rec.toEntries(options.deployments ?? {})) {
    const issues = [
      ...Deployments.issues(deployment),
      ...(`${deployment.chainId}` === key ? [] : [`the deployment is for chain ${deployment.chainId}, not ${key}`])
    ]
    if (issues.length > 0) return configError(new ConfigError.InvalidDeployment({ issues }), Number(key))
  }

  const reach = routes(options, deployments)
  const resolved = config.resolve(options)
  const clients = new Map<number, Awakened.ViemClient>()
  const clientOf = (id: number) => {
    const existing = clients.get(id)
    if (existing !== undefined) return existing

    const transport = reach.transportOf(id)
    if (transport === undefined) return undefined

    const client = createClient({
      chain: reach.chainOf(id),
      transport,
      ccipRead: { request: ccipRequest(resolved) },
      ...(options.pollingInterval === undefined ? {} : { pollingInterval: options.pollingInterval }),
      ...(options.cacheTime === undefined ? {} : { cacheTime: options.cacheTime })
    })
    clients.set(id, client)

    return client
  }
  const batchers = new Map<number, RequestResolver.RequestResolver<ContractRead>>()
  const batcherOf = (id: number) => {
    const { multicall } = resolved.batch
    const client = clientOf(id)
    if (multicall === false || client === undefined) return undefined

    const batcher = batchers.get(id) ?? makeResolver(client, multicall)
    batchers.set(id, batcher)

    return batcher
  }
  if (reach.transportOf(chainId) === undefined) {
    return configError(new ConfigError.ChainNotConfigured({ chainId }), chainId)
  }

  const walletAccount = typeof options.wallet === "object" ? asClient(options.wallet).account : undefined
  const signer = options.account ?? walletAccount
  const wallets = walletOn(options, reach)
  let lastWallet: WalletClient | undefined
  const self = Object.create(Proto)
  self.chain = Object.freeze({ id: chainId, name: options.chain.name })
  self.deployments = deployments
  const adapterAccount = adapter?.currentAccount
  if (adapterAccount === undefined || signer !== undefined) self.account = addressOf(signer)
  // An adapter's wallet knows its account at any time: plans and reads that default to `awakened.account` follow it.
  else Object.defineProperty(self, "account", { get: adapterAccount, enumerable: true })
  self.config = resolved
  states.set(self, {
    clientOf,
    walletOn: (id) => Effect.tap(wallets(id), (wallet) => Effect.sync(() => (lastWallet = wallet))),
    chainOf: reach.chainOf,
    switchChain: options.switchChain !== false,
    signer,
    currentAccount: () =>
      addressOf(options.account) ?? adapterAccount?.() ?? addressOf(lastWallet?.account ?? walletAccount),
    batcherOf
  })

  return Result.succeed(self)
}

/** @internal */
export const fromViem = (
  client: Awakened.ViemClientLike,
  options?: Awakened.fromViem.Options
): Result.Result<Awakened.Awakened, ConfigError.ConfigError> => {
  const { chain } = client
  if (chain === undefined) {
    return Result.fail(
      new ConfigError.ConfigError({
        reason: new ConfigError.InvalidOption({
          option: "client.chain",
          detail: "make the viem client with a `chain`"
        }),
        operation: "Awakened.fromViem"
      })
    )
  }

  // The client reads its own chain, and signs when it has an account.
  return make({
    ...options,
    chain,
    transports: { ...options?.transports, [chain.id]: custom({ request: client.request }) },
    pollingInterval: options?.pollingInterval ?? client.pollingInterval,
    ...(client.account === undefined ? {} : { wallet: client })
  })
}

/** @internal */
export const clientOf = (
  awakened: Awakened.Awakened,
  chainId: number
): Result.Result<Awakened.ViemClient, ConfigError.ConfigError> => {
  const client = stateOf(awakened).clientOf(chainId)

  return client === undefined
    ? Result.fail(
      new ConfigError.ConfigError({ reason: new ConfigError.ChainNotConfigured({ chainId }), chainId })
    )
    : Result.succeed(client)
}

/**
 * The contracts on a chain, or `ConfigError` (`UnknownChain`) when the client knows none.
 *
 * @internal
 */
export const deploymentOf = (
  awakened: Awakened.Awakened,
  chainId: number
): Result.Result<Deployments.Deployment, ConfigError.ConfigError> => {
  const deployment = awakened.deployments[chainId]

  return deployment === undefined
    ? Result.fail(new ConfigError.ConfigError({ reason: new ConfigError.UnknownChain({ chainId }), chainId }))
    : Result.succeed(deployment)
}

/**
 * A key that changes when the client's chain, signer or indexer does: `<chainId>:<account>:<indexer>`, the account
 * lowercase, and each empty without one.
 *
 * @internal
 */
export const cacheKey = (awakened: Awakened.Awakened): string => {
  const account = stateOf(awakened).currentAccount()

  return `${awakened.chain.id}:${account === undefined ? "" : Str.toLowerCase(account)}:${
    awakened.config.indexer?.key ?? ""
  }`
}
