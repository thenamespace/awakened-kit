import * as Arr from "effect/Array"
import * as Cache from "effect/Cache"
import * as Effect from "effect/Effect"
import type { Account, Address } from "viem"

import type * as Awakened from "../../Awakened.ts"
import type * as AwakenedError from "../../AwakenedError.ts"
import type * as Plan from "../../Plan.ts"
import * as PlanError from "../../PlanError.ts"
import type * as Write from "../../Write.ts"
import { addressOf } from "../awakened/wallet.ts"
import { merge } from "../plan/plan.ts"
import { isPlan } from "../plan/schema.ts"
import { make as makeReader } from "../rpc/reader.ts"
import type { Explanation } from "./explain.ts"
import { context as routeContext, routeOf } from "./route.ts"
import { resolveSigner, type Signer } from "./signer.ts"
import { type Confirmed, definitionOf } from "./write.ts"

/**
 * What the pipeline takes: a write, writes to send as one plan, or a plan prepared before.
 */
export type Input = Write.Write.Any | Plan.Plan | ReadonlyArray<Write.Write.Any>

/**
 * The options every pipeline function takes.
 *
 * @internal
 */
export interface PlanOptions {
  readonly account?: Account | Address | undefined
  readonly via?: Write.Write.Via<unknown> | undefined
}

/**
 * The account a plan is prepared for: the call's, then the client's.
 *
 * @internal
 */
export const accountOf = (awakened: Awakened.Awakened, options: PlanOptions): Address | undefined =>
  addressOf(options.account) ?? awakened.account

/**
 * A plan ready to simulate or send, the value its writes return, and how its reverts are explained.
 *
 * @internal
 */
export interface Prepared {
  readonly plan: Plan.Plan
  readonly value: unknown
  readonly explanation: Explanation
  /** Checks the plan once more, asks for the signatures it needs, and returns what to send. */
  readonly sign?: ((signer: Signer) => Effect.Effect<Prepared, AwakenedError.AwakenedError>) | undefined
  /** What only one send at a time may do (`Definition.exclusive`). */
  readonly exclusive?: ReadonlyArray<string> | undefined
  /** Whether there may be nothing to send (`Definition.mayBeEmpty`). */
  readonly mayBeEmpty?: boolean | undefined
  /** Reads the value again from the receipts, for writes whose value only they know (`Definition.confirmed`). */
  readonly confirm?:
    | ((input: Omit<Confirmed<unknown>, "value" | "plan">) => Effect.Effect<unknown, AwakenedError.AwakenedError>)
    | undefined
}

const prepared = new WeakMap<Plan.Plan, Prepared>()

/**
 * Keeps what a plan object cannot carry, so sending that object returns the writes' value.
 *
 * @internal
 */
export const remember = (input: Prepared): Plan.Plan => {
  prepared.set(input.plan, input)

  return input.plan
}

/**
 * Plans the input for `options.account`, through `options.via` when given. A tuple runs every planner in order, each with the
 * plans before it, then merges the plans (`Plan.merge`), and its value is the tuple of each write's value. A plan is taken as
 * it is, with what `remember` kept of it.
 *
 * **Details**
 *
 * - A route's `sender` is asked at most once per chain, when a planner or an explainer asks for it.
 * - A route's `prepare` rewrites the merged plan, which keeps its id.
 *
 * @internal
 */
export const planInput = Effect.fnUntraced(function*(
  awakened: Awakened.Awakened,
  input: Input,
  options: PlanOptions
): Effect.fn.Return<Prepared, AwakenedError.AwakenedError> {
  if (isPlan(input)) return prepared.get(input) ?? { plan: input, value: undefined, explanation: { explainers: [] } }

  const { via } = options
  const account = accountOf(awakened, options)
  const tuple = Array.isArray(input)
  const writes: ReadonlyArray<Write.Write.Any> = tuple ? input : [input]
  const definitions = writes.map(definitionOf)
  const operation = definitions.map((definition) => definition.operation).join("+")
  const route = via === undefined ? undefined : routeOf(via)
  const { sender } = route ?? {}
  const reader = yield* Effect.fromResult(makeReader(awakened, {}, { operation, account }))
  const senders = yield* Cache.make({
    capacity: Number.POSITIVE_INFINITY,
    lookup: (chainId: number): Effect.Effect<Address | undefined, Write.Write.SendError> =>
      sender === undefined
        ? Effect.succeed(account)
        : Effect.flatMap(routeContext(awakened, chainId, account), (context) => sender(context, awakened))
  })
  const routedSender = (chainId: number) => Cache.get(senders, chainId)

  const context = {
    awakened,
    account,
    sender: routedSender,
    signer: (chainId: number) => resolveSigner(awakened, chainId, options.account),
    routed: route?.send !== undefined,
    reader
  }
  const plans: Array<Plan.Plan> = []
  for (const definition of definitions) {
    // Its own span: what a planner reads is told apart from the other writes' and from the send.
    plans.push(
      yield* definition.plan({ ...context, earlier: [...plans] }).pipe(Effect.withSpan(definition.operation))
    )
  }
  const [head] = plans
  if (head === undefined) {
    return yield* new PlanError.PlanError({
      reason: new PlanError.PlanInvalid({ detail: "there are no writes to send" }),
      operation: "Write.send"
    })
  }

  const values = definitions.map((definition, index) => definition.value(plans[index] ?? head))
  const complete = Effect.fnUntraced(function*(
    own: readonly [Plan.Plan, ...ReadonlyArray<Plan.Plan>]
  ): Effect.fn.Return<Prepared, AwakenedError.AwakenedError> {
    const merged = tuple ? yield* Effect.fromResult(merge(own)) : own[0]
    const plan = route?.prepare === undefined ? merged : {
      ...(yield* Effect.flatMap(
        routeContext(awakened, merged.chainId, account),
        (viaContext) => route.prepare?.(merged, viaContext, awakened) ?? Effect.succeed(merged)
      )),
      id: merged.id,
      via: route.id
    }
    const confirm = definitions.every((definition) => definition.confirmed === undefined)
      ? undefined
      : (input: Omit<Confirmed<unknown>, "value" | "plan">) =>
        Effect.map(
          Effect.forEach(definitions, (definition, index) =>
            definition.confirmed === undefined
              ? Effect.succeed(values[index])
              : definition.confirmed({ ...input, plan: own[index] ?? own[0], value: values[index] }).pipe(
                Effect.withSpan(`${definition.operation}.confirmed`)
              )),
          (confirmed) => tuple ? confirmed : confirmed[0]
        )

    return {
      plan,
      value: tuple ? values : values[0],
      confirm,
      exclusive: Arr.flatMap(
        definitions,
        ({ exclusive }, index) => exclusive === undefined ? [] : [exclusive(plans[index] ?? head)]
      ),
      mayBeEmpty: definitions.every((definition) => definition.mayBeEmpty === true),
      explanation: {
        explainers: [...definitions.flatMap((definition) => definition.explain ?? []), ...route?.explain ?? []],
        sender: sender === undefined ? undefined : routedSender(plan.chainId)
      }
    }
  })
  const unsigned = yield* complete([head, ...plans.slice(1)])
  if (definitions.every((definition) => definition.sign === undefined)) return unsigned

  return {
    ...unsigned,
    sign: Effect.fnUntraced(function*(signer) {
      const [first = head, ...rest] = yield* Effect.forEach(definitions, (definition, index) => {
        const plan = plans[index] ?? head

        return definition.sign === undefined ? Effect.succeed(plan) : definition.sign(plan, signer)
      })
      // Nothing was signed: a route need not rewrite the plan again.
      if (unsigned.plan.requirements.every(({ kind }) => kind !== "signature")) return unsigned
      const signed = yield* complete([first, ...rest])

      return {
        ...signed,
        plan: {
          ...signed.plan,
          id: unsigned.plan.id,
          requirements: signed.plan.requirements.filter(({ kind }) => kind !== "signature")
        }
      }
    })
  }
})
