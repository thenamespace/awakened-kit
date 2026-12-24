import type * as Effect from "effect/Effect"
import * as Inspectable from "effect/Inspectable"
import * as Pipeable from "effect/Pipeable"
import * as Predicate from "effect/Predicate"
import type { Address, TransactionReceipt } from "viem"

import type * as Awakened from "../../Awakened.ts"
import type * as AwakenedError from "../../AwakenedError.ts"
import type * as Plan from "../../Plan.ts"
import type * as Write from "../../Write.ts"
import type { CallError } from "../errors/fromViem.ts"
import type { Reader } from "../rpc/reader.ts"
import type { Explainer } from "./explain.ts"
import type { Signer } from "./signer.ts"

// The public interface declares the same key (`Write.ts`).
const TypeId = "~@awakened-fun/sdk/Write" as const

/**
 * What a planner knows when it builds a write's plan.
 *
 * @internal
 */
export interface PlanContext {
  readonly awakened: Awakened.Awakened
  /** The signer the plan is prepared for, when one is known. */
  readonly account: Address | undefined
  /**
   * The account the plan's calls run as (`msg.sender`) on a chain: the route's (`Write.via` with `sender`), else
   * `account`. The route is asked only when a planner asks, and once per chain and send.
   */
  readonly sender: (chainId: number) => Effect.Effect<Address | undefined, Write.Write.SendError>
  /** The wallet that sends, switched to a chain, for a write that needs to know it. */
  readonly signer: (chainId: number) => Effect.Effect<Signer, CallError>
  /** Whether a route sends the plan's steps: steps the signer must send itself need `from: "signer"`. */
  readonly routed: boolean
  /** Reads on the client's main chain at its latest block. `on(reader, chainId)` reads another. */
  readonly reader: Reader
  /**
   * The plans of the writes before this one in the same send. The chain does not show what they do yet, such as an
   * agent the first one registers and this one changes.
   */
  readonly earlier: ReadonlyArray<Plan.Plan>
}

/**
 * What a write's `confirmed` reads once its plan is sent.
 *
 * @internal
 */
export interface Confirmed<A> {
  /** The write's own plan, before a merge or a route rewrote it. */
  readonly plan: Plan.Plan
  /** What `value` returned for it. */
  readonly value: A
  /** The receipt of every transaction the send made, in order. */
  readonly receipts: ReadonlyArray<TransactionReceipt>
  /** Reads on the plan's chain at its latest block. */
  readonly reader: Reader
}

/**
 * How a write becomes a plan, and what it returns once sent.
 *
 * @internal
 */
export interface Definition<A, E> {
  readonly operation: string
  /** The options the public constructor took, which `Write.key` names the write by; `undefined` when it takes none. */
  readonly options: unknown
  /** Whether a plan without calls means that nothing is left to do. Sending one fails otherwise. */
  readonly mayBeEmpty?: true | undefined
  readonly plan: (context: PlanContext) => Effect.Effect<Plan.Plan, E | Write.Write.SendError>
  /** What the write returns beyond hashes, read from its own plan. */
  readonly value: (plan: Plan.Plan) => A
  /**
   * What the write returns once sent, when only the receipts or the state after them know it, such as the ID of a
   * registered agent. `value` gives what is known before; a resumed send returns nothing.
   */
  readonly confirmed?: ((input: Confirmed<A>) => Effect.Effect<A, E | Write.Write.SendError>) | undefined
  /**
   * Names what only one send at a time may do. A second one fails with `PlanInProgress`, in this process and in the
   * browser's other tabs.
   */
  readonly exclusive?: ((plan: Plan.Plan) => string) | undefined
  /**
   * The last look before the wallet opens: it refuses a plan that is too old by now, or finishes it with a signature, once a send starts. Planning asks for none, so an app can show the plan first: it has
   * a `signature` requirement for each. The result keeps the plan's shape.
   */
  readonly sign?: ((plan: Plan.Plan, signer: Signer) => Effect.Effect<Plan.Plan, E | Write.Write.SendError>) | undefined
  /**
   * Explains a revert of the write's plan, in simulation or when sent, before the generic explanations: tried in
   * order, the first `Some` wins (`internal/write/explain.ts`).
   */
  readonly explain?: ReadonlyArray<Explainer<E | Write.Write.SendError>> | undefined
}

const definitions = new WeakMap<Write.Write.Any, Definition<unknown, AwakenedError.AwakenedError>>()

const Proto = {
  ...Pipeable.Prototype,
  ...Inspectable.BaseProto,
  [TypeId]: { _A: (a: unknown) => a, _E: (e: unknown) => e },
  toJSON(this: Write.Write.Any) {
    return { _id: "Write", operation: this.operation }
  }
}

/** @internal */
export const isWrite = (u: unknown): u is Write.Write.Any => Predicate.hasProperty(u, TypeId)

/** @internal */
export const make = <A, E>(definition: Definition<A, E>): Write.Write<A, E> => {
  const self = Object.create(Proto)
  self.operation = definition.operation
  // `confirmed` takes the value it returns, so the definition is invariant in `A`; the pipeline keeps the pair. An app's own
  // service can fail with errors of its own, which the pipeline only passes on.
  definitions.set(self, definition as unknown as Definition<unknown, AwakenedError.AwakenedError>)

  return self
}

/**
 * The definition of a write. Every `Write` value comes from `make`, which registers it.
 *
 * @internal
 */
export const definitionOf = (write: Write.Write.Any): Definition<unknown, AwakenedError.AwakenedError> => {
  const definition = definitions.get(write)
  if (definition === undefined) throw new Error("@awakened-fun/sdk: the write was not made by this copy of the package")

  return definition
}
