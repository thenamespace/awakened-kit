/**
 * Writes: what the SDK sends, as values you prepare, simulate, estimate and send, with the client read from the
 * `Awakened` service and failures in the error channel.
 *
 * @stability stable
 * @since 0.1.0
 */
import * as Effect from "effect/Effect"
import type { Address } from "viem"

import * as pipeline from "../internal/write/pipeline.ts"
import * as progress from "../internal/write/progress.ts"
import * as route from "../internal/write/route.ts"
import type * as Plan from "../Plan.ts"
import type * as PlanError from "../PlanError.ts"
import * as Root from "../Write.ts"
import { Awakened } from "./Awakened.ts"

/**
 * A write the SDK can send; see `Write.Write` in the Promise API.
 *
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export type Write<A = void, E = never> = Root.Write<A, E>

/**
 * Types of `Write.Write`.
 *
 * @stability stable
 * @since 0.1.0
 */
export declare namespace Write {
  /**
   * The failures any send can have, whatever it sends; see `Write.Write.SendError` in the Promise API.
   *
   * @stability stable
   * @category errors
   * @since 0.1.0
   */
  export type SendError = Root.Write.SendError
}

/**
 * Checks whether a value is a write.
 *
 * @stability stable
 * @category guards
 * @since 0.1.0
 */
export const isWrite: (u: unknown) => u is Root.Write.Any = Root.isWrite

/**
 * A key that names a write by its operation and options; see `Write.key` in the Promise API.
 *
 * @stability stable
 * @category getters
 * @since 0.1.0
 */
export const key: (write: Root.Write.Any) => string = Root.key

/**
 * Makes a write from contract calls, sent in order as one step; see `Write.fromCalls` in the Promise API.
 *
 * @stability stable
 * @category constructors
 * @since 0.1.0
 */
export const fromCalls: (options: Root.fromCalls.Options) => Root.Write<void> = Root.fromCalls

/**
 * The members of a route made with the Effect `Write.via`: Effects that fail with `E` and read the client from the
 * `Awakened` service.
 *
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export interface ViaOptions<E> {
  readonly id: string
  readonly sender?: ((context: Root.Write.Via.Context) => Effect.Effect<Address, E, Awakened>) | undefined
  readonly prepare?:
    | ((plan: Plan.Plan, context: Root.Write.Via.Context) => Effect.Effect<Plan.Plan, E, Awakened>)
    | undefined
  readonly send?: ((step: Plan.Step, context: Root.Write.Via.Context) => Effect.Effect<string, E, Awakened>) | undefined
  readonly status?:
    | ((reference: string, context: Root.Write.Via.Context) => Effect.Effect<Root.Write.Via.Status, E, Awakened>)
    | undefined
}

/**
 * Makes a custom route whose members are Effects; see `Write.via` in the Promise API for the rules routes follow.
 * Passing it as `via` adds its error type, `E`, to the send's errors: they pass through as they are, and none becomes
 * `PlanError` (`RouteFailed`).
 *
 * **Example** (A route that tags its plans)
 *
 * ```ts import.meta.vitest
 * import { Write } from "@awakened-fun/sdk/effect"
 * import * as Effect from "effect/Effect"
 *
 * const route = Write.via({ id: "relayer", prepare: (plan) => Effect.succeed({ ...plan, operation: "relayed" }) })
 *
 * route.id // => "relayer"
 * ```
 *
 * @stability stable
 * @category routes
 * @since 0.1.0
 */
export const via = <E = never>(options: ViaOptions<E>): Root.Write.Via<E> => {
  const { id, prepare, send, sender, status } = options

  return route.make<E>({
    id,
    sender: sender && ((context, awakened) => Effect.provideService(sender(context), Awakened, awakened)),
    prepare: prepare &&
      ((plan, context, awakened) => Effect.provideService(prepare(plan, context), Awakened, awakened)),
    send: send && ((step, context, awakened) => Effect.provideService(send(step, context), Awakened, awakened)),
    status: status &&
      ((reference, context, awakened) => Effect.provideService(status(reference, context), Awakened, awakened))
  })
}

/**
 * Checks whether a value is a route made with `Write.via`.
 *
 * @stability stable
 * @category guards
 * @since 0.1.0
 */
export const isVia: (u: unknown) => u is Root.Write.Via<unknown> = Root.isVia

/**
 * Options of the Effect `Write.prepare`, `Write.simulate` and `Write.estimateGas`, with route `V`.
 *
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export type PrepareOptions<V> = Omit<Root.prepare.Options, "signal" | "via"> & { readonly via?: V | undefined }

/**
 * Options of the Effect `Write.send`, with route `V`.
 *
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export type SendOptions<V> = Omit<Root.send.Options, "signal" | "via"> & { readonly via?: V | undefined }

/**
 * Types of `Write.send`.
 *
 * @stability stable
 * @since 0.1.0
 */
export declare namespace send {
  /**
   * What `Write.send` fails with for `W`, besides the errors of its route (`via`).
   *
   * @stability stable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType<W> = Root.send.ErrorType<W>
}

/**
 * Plans, simulates and sends a write, writes merged into one plan, or a plan; see `Write.send` in the Promise API.
 *
 * @stability stable
 * @category sending
 * @since 0.1.0
 */
export const send = <
  const W extends
    | Root.Write.Any
    | Plan.Plan<any>
    | readonly [Root.Write.Any, ...ReadonlyArray<Root.Write.Any>]
    | ReadonlyArray<Root.Write.Any>,
  V extends Root.Write.Via<any> = never
>(
  write: W,
  options?: SendOptions<V>
): Effect.Effect<
  Root.Write.Result<Root.Write.Success<W>>,
  send.ErrorType<W> | Root.Write.Via.Error<V>,
  Awakened
> =>
  // The pipeline is untyped in the write's value and errors; `Write.Success` and `Write.Error` name them.
  Effect.flatMap(Awakened, (awakened) => pipeline.send(awakened, write, options ?? {})) as Effect.Effect<
    Root.Write.Result<Root.Write.Success<W>>,
    send.ErrorType<W> | Root.Write.Via.Error<V>,
    Awakened
  >

/**
 * Plans a write, or writes merged in order, without sending it; see `Write.prepare` in the Promise API.
 *
 * @stability stable
 * @category sending
 * @since 0.1.0
 */
export const prepare = <
  const W extends
    | Root.Write.Any
    | readonly [Root.Write.Any, ...ReadonlyArray<Root.Write.Any>]
    | ReadonlyArray<Root.Write.Any>,
  V extends Root.Write.Via<any> = never
>(
  write: W,
  options?: PrepareOptions<V>
): Effect.Effect<
  Plan.Plan<Root.Write.Success<W>>,
  Root.Write.Error<W> | Root.Write.SendError | Root.Write.Via.Error<V>,
  Awakened
> =>
  Effect.flatMap(Awakened, (awakened) => pipeline.prepare(awakened, write, options ?? {})) as Effect.Effect<
    Plan.Plan<Root.Write.Success<W>>,
    Root.Write.Error<W> | Root.Write.SendError | Root.Write.Via.Error<V>,
    Awakened
  >

/**
 * Simulates every step of a write or a plan in order; see `Write.simulate` in the Promise API.
 *
 * @stability stable
 * @category sending
 * @since 0.1.0
 */
export const simulate = <
  const W extends
    | Root.Write.Any
    | Plan.Plan<any>
    | readonly [Root.Write.Any, ...ReadonlyArray<Root.Write.Any>]
    | ReadonlyArray<Root.Write.Any>,
  V extends Root.Write.Via<any> = never
>(
  write: W,
  options?: PrepareOptions<V>
): Effect.Effect<Plan.Simulation, Root.Write.Error<W> | Root.Write.SendError | Root.Write.Via.Error<V>, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => pipeline.simulate(awakened, write, options ?? {})) as Effect.Effect<
    Plan.Simulation,
    Root.Write.Error<W> | Root.Write.SendError | Root.Write.Via.Error<V>,
    Awakened
  >

/**
 * The gas and value sending a write or a plan takes; see `Write.estimateGas` in the Promise API.
 *
 * @stability stable
 * @category sending
 * @since 0.1.0
 */
export const estimateGas = <
  const W extends
    | Root.Write.Any
    | Plan.Plan<any>
    | readonly [Root.Write.Any, ...ReadonlyArray<Root.Write.Any>]
    | ReadonlyArray<Root.Write.Any>,
  V extends Root.Write.Via<any> = never
>(
  write: W,
  options?: PrepareOptions<V>
): Effect.Effect<Plan.Estimate, Root.Write.Error<W> | Root.Write.SendError | Root.Write.Via.Error<V>, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => pipeline.estimateGas(awakened, write, options ?? {})) as Effect.Effect<
    Plan.Estimate,
    Root.Write.Error<W> | Root.Write.SendError | Root.Write.Via.Error<V>,
    Awakened
  >

/**
 * Continues a send that was interrupted; see `Write.resume` in the Promise API.
 *
 * @stability stable
 * @category sending
 * @since 0.1.0
 */
export const resume = <V extends Root.Write.Via<any> = never>(
  target: { readonly id: string } | Plan.Progress,
  options?: Omit<SendOptions<V>, "account"> & Pick<Root.resume.Options, "ifMissing">
): Effect.Effect<Root.Write.Result<void>, Root.Write.SendError | Root.Write.Via.Error<V>, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => pipeline.resume(awakened, target, options ?? {})) as Effect.Effect<
    Root.Write.Result<void>,
    Root.Write.SendError | Root.Write.Via.Error<V>,
    Awakened
  >

/**
 * The saved progress of a plan sent before; see `Write.getProgress` in the Promise API.
 *
 * @stability stable
 * @category progress
 * @since 0.1.0
 */
export const getProgress = (
  options: Omit<Root.getProgress.Options, "signal">
): Effect.Effect<Plan.Progress, PlanError.PlanError, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => progress.getProgress(awakened, options.id, "Write.getProgress"))

/**
 * The saved progress of every plan in the client's storage; see `Write.listProgress` in the Promise API.
 *
 * @stability stable
 * @category progress
 * @since 0.1.0
 */
export const listProgress = (
  options?: Omit<Root.listProgress.Options, "signal">
): Effect.Effect<ReadonlyArray<Plan.Progress>, PlanError.PlanError, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => progress.listProgress(awakened, options ?? {}))

/**
 * Types of `Write.reconcile`.
 *
 * @stability stable
 * @since 0.1.0
 */
export declare namespace reconcile {
  /**
   * What `Write.reconcile` fails with; see `Write.reconcile.ErrorType` in the Promise API.
   *
   * @stability stable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.reconcile.ErrorType
}

/**
 * Records a transaction sent outside the SDK for a step; see `Write.reconcile` in the Promise API.
 *
 * @stability stable
 * @category progress
 * @since 0.1.0
 */
export const reconcile = (
  options: Omit<Root.reconcile.Options, "signal">
): Effect.Effect<Plan.Progress, reconcile.ErrorType, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => progress.reconcile(awakened, options))
