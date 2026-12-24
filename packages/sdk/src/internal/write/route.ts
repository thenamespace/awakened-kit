import * as Clock from "effect/Clock"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Inspectable from "effect/Inspectable"
import * as Pipeable from "effect/Pipeable"
import * as Predicate from "effect/Predicate"
import type { Address, Hex } from "viem"

import type * as Awakened from "../../Awakened.ts"
import type * as AwakenedError from "../../AwakenedError.ts"
import * as ChainError from "../../ChainError.ts"
import type * as Plan from "../../Plan.ts"
import * as PlanError from "../../PlanError.ts"
import type * as Write from "../../Write.ts"
import { clientOf, stateOf } from "../awakened/awakened.ts"
import { isAwakenedError } from "../errors/awakenedError.ts"
import type { Explainer } from "./explain.ts"
import type { Signer } from "./signer.ts"

// The public interface declares the same key (`Write.ts`).
const TypeId = "~@awakened-fun/sdk/Write/Via" as const

/**
 * What a route says of a step it sent. `isMissing` is for a route that found no trace of it: nobody may have it.
 *
 * @internal
 */
export type Status = Write.Write.Via.Status & { readonly isMissing?: boolean | undefined }

/**
 * A route's members, each an Effect with the route's own errors. `awakened` is the client the write runs on: the Effect
 * API provides it as the `Awakened` service.
 *
 * @internal
 */
export interface Route<E> {
  readonly id: string
  readonly sender?:
    | ((context: Write.Write.Via.Context, awakened: Awakened.Awakened) => Effect.Effect<Address, E>)
    | undefined
  readonly prepare?:
    | ((plan: Plan.Plan, context: Write.Write.Via.Context, awakened: Awakened.Awakened) => Effect.Effect<Plan.Plan, E>)
    | undefined
  /**
   * `signer` is the write's own, with the call's local account when it has one. A route that knows its reference before it
   * sends saves it with `refer`, so a lost answer loses nothing, and takes it back with `undefined` once it was refused.
   */
  readonly send?:
    | ((
      step: Plan.Step,
      context: Write.Write.Via.Context,
      awakened: Awakened.Awakened,
      signer: Signer,
      refer: (reference: string | undefined) => Effect.Effect<void>
    ) => Effect.Effect<string, E>)
    | undefined
  readonly status?:
    | ((
      reference: string,
      context: Write.Write.Via.Context,
      awakened: Awakened.Awakened
    ) => Effect.Effect<Status, E>)
    | undefined
  /** How long a step may take to land, in milliseconds, for a send without a `timeout`. Without one it waits for ever. */
  readonly timeout?: number | undefined
  /** Explains a revert of a plan the route rewrote, when the write's own explainers do not know why. */
  readonly explain?: ReadonlyArray<Explainer<E | Write.Write.SendError>> | undefined
}

// The pipeline is untyped in a route's errors: `E` lives on the public `Via<E>` and `Write.send`'s signature only.
const routes = new WeakMap<Write.Write.Via<unknown>, Route<Write.Write.SendError>>()

const Proto = {
  ...Pipeable.Prototype,
  ...Inspectable.BaseProto,
  [TypeId]: { _E: (e: unknown) => e },
  toJSON(this: Write.Write.Via<unknown>) {
    return { _id: "Write.Via", id: this.id }
  }
}

/** @internal */
export const isVia = (u: unknown): u is Write.Write.Via<unknown> => Predicate.hasProperty(u, TypeId)

/** @internal */
export const make = <E>(route: Route<E>): Write.Write.Via<E> => {
  const self = Object.create(Proto)
  self.id = route.id
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- see `routes`: the pipeline does not track `E`
  routes.set(self, route as unknown as Route<Write.Write.SendError>)

  return self
}

/**
 * The members of a route. Every `Via` value comes from `make`, which registers it.
 *
 * @internal
 */
export const routeOf = (via: Write.Write.Via<unknown>): Route<Write.Write.SendError> => {
  const route = routes.get(via)
  if (route === undefined) throw new Error("@awakened-fun/sdk: the route was not made by this copy of the package")

  return route
}

/**
 * A route whose members return Promises. A rejection that is an Awakened error passes through; anything else becomes
 * `PlanError` `RouteFailed`, with the rejection as its cause.
 *
 * @internal
 */
export const fromPromise = (options: {
  readonly id: string
  readonly sender?: ((context: Write.Write.Via.Context) => Promise<Address>) | undefined
  readonly prepare?: ((plan: Plan.Plan, context: Write.Write.Via.Context) => Promise<Plan.Plan>) | undefined
  readonly send?: ((step: Plan.Step, context: Write.Write.Via.Context) => Promise<string>) | undefined
  readonly status?:
    | ((reference: string, context: Write.Write.Via.Context) => Promise<Write.Write.Via.Status>)
    | undefined
}): Write.Write.Via<AwakenedError.AwakenedError> => {
  const attempt = <A>(f: () => Promise<A>, chainId: number): Effect.Effect<A, AwakenedError.AwakenedError> =>
    Effect.tryPromise({
      try: f,
      catch: (cause) =>
        isAwakenedError(cause)
          ? cause
          : new PlanError.PlanError({ reason: new PlanError.RouteFailed({ via: options.id, cause }), chainId })
    })
  const { sender, prepare, send, status } = options

  return make<AwakenedError.AwakenedError>({
    id: options.id,
    sender: sender && ((context) => attempt(() => sender(context), context.chainId)),
    prepare: prepare && ((plan, context) => attempt(() => prepare(plan, context), context.chainId)),
    send: send && ((step, context) => attempt(() => send(step, context), context.chainId)),
    status: status && ((reference, context) => attempt(() => status(reference, context), context.chainId))
  })
}

/**
 * What a route sees of a write on `chainId`: the chain's read client, the signer, and its wallet when there is one.
 *
 * @internal
 */
export const context = Effect.fnUntraced(function*(
  awakened: Awakened.Awakened,
  chainId: number,
  account: Address | undefined
): Effect.fn.Return<Write.Write.Via.Context, Write.Write.SendError> {
  const publicClient = yield* Effect.fromResult(clientOf(awakened, chainId))
  const walletClient = yield* stateOf(awakened).walletOn(chainId)

  return { chainId, account, publicClient, walletClient }
})

/**
 * Follows a step a route sent, by the reference it returned, until it lands: its transactions, or `undefined` when it
 * failed before landing and can be sent again. A failure with transactions fails as `TransactionReverted`. A route
 * without `status` is trusted to have landed the step when `send` returned, with no hashes to show. It fails as
 * `ReceiptTimeout` after `timeout` milliseconds, the send's or the route's own; a resume follows the step again. With
 * `ifMissing: "resend"`, a step the route found no trace of can be sent again too.
 *
 * @internal
 */
export const follow = Effect.fnUntraced(function*(
  via: Write.Write.Via<unknown>,
  context: Write.Write.Via.Context,
  awakened: Awakened.Awakened,
  reference: string,
  timeout: number | undefined,
  ifMissing: "wait" | "resend" = "wait"
): Effect.fn.Return<ReadonlyArray<Hex> | undefined, Write.Write.SendError> {
  const route = routeOf(via)
  const { status } = route
  if (status === undefined) return []

  const limit = timeout ?? route.timeout
  const until = limit === undefined ? undefined : (yield* Clock.currentTimeMillis) + limit
  for (;;) {
    const outcome = yield* status(reference, context, awakened)
    if (outcome.status === "success") return outcome.hashes
    if (outcome.status === "failed") {
      const hash = outcome.hashes?.at(-1)
      if (hash === undefined) return undefined

      return yield* new ChainError.ChainError({
        reason: new ChainError.TransactionReverted({ hash, detail: `the ${via.id} route says: ${outcome.reason}` }),
        chainId: context.chainId
      })
    }

    if (outcome.isMissing === true && ifMissing === "resend") return undefined

    if (until !== undefined && (yield* Clock.currentTimeMillis) >= until) {
      return yield* new ChainError.ChainError({
        reason: new ChainError.ReceiptTimeout({ detail: `the ${via.id} route still waits for ${reference}` }),
        chainId: context.chainId
      })
    }

    yield* Effect.sleep(Duration.millis(context.publicClient.pollingInterval))
  }
})
