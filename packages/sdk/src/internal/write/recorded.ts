import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import type { Hex } from "viem"
import { getTransaction } from "viem/actions"

import type * as Awakened from "../../Awakened.ts"
import type * as Plan from "../../Plan.ts"
import * as PlanError from "../../PlanError.ts"
import type * as Write from "../../Write.ts"
import { findCause, isNamed } from "../errors/foreign.ts"
import { fromViem } from "../errors/fromViem.ts"
import { follow, type Route } from "./route.ts"
import type { Proposal } from "./safe.ts"
import { executionOf, followBundle, type Transport } from "./transport.ts"

/**
 * What a resume does with a transaction or bundle that nobody knows: wait for it, or send its calls again.
 *
 * @internal
 */
export type IfMissing = "wait" | "resend"

/**
 * Whether a step was handed to a wallet, a route or a node before.
 *
 * @internal
 */
export const isRecorded = (progress: Plan.Progress, step: Plan.Step): boolean =>
  progress.submitted[step.id] !== undefined || progress.bundles[step.id] !== undefined
  || progress.references[step.id] !== undefined || progress.safeTransactions?.[step.id] !== undefined

const without = <A>(record: Readonly<Record<string, A>>, id: string): Readonly<Record<string, A>> => {
  const { [id]: _removed, ...rest } = record

  return rest
}

/**
 * The progress without what it says about `step`, before the step is sent again: what the old attempt left would be taken
 * for the new one's.
 *
 * @internal
 */
export const forget = (progress: Plan.Progress, step: Plan.Step): Partial<Plan.Progress> => ({
  submitted: without(progress.submitted, step.id),
  bundles: without(progress.bundles, step.id),
  references: without(progress.references, step.id),
  ...(progress.safeTransactions === undefined
    ? {}
    : { safeTransactions: without(progress.safeTransactions, step.id) })
})

// The hashes from the first on that the node knows. The calls after them were never mined.
const knownOf = Effect.fnUntraced(function*(
  { client, context }: Transport,
  hashes: ReadonlyArray<Hex>
): Effect.fn.Return<ReadonlyArray<Hex>, Write.Write.SendError> {
  const known = yield* Effect.forEach(hashes, (hash) =>
    Effect.tryPromise({
      try: () =>
        getTransaction(client, { hash }).then(
          () => true,
          (error: unknown) => {
            if (findCause(error, (cause) => isNamed(cause, ["TransactionNotFoundError"])) !== undefined) return false

            throw error
          }
        ),
      catch: (error) => fromViem(error, { ...context, functionName: "eth_getTransactionByHash" })
    }))

  return Arr.takeWhile(hashes, (_, index) => known[index] === true)
})

/**
 * What a step submitted before became: its transactions, or `undefined` when it has to be sent again. Nothing here takes
 * silence for "it never landed": a node that does not know a transaction, or a wallet that forgot a bundle, may still land
 * it, so its receipt is waited for unless the app chose `"resend"`.
 *
 * @internal
 */
export const hashesOf = Effect.fnUntraced(function*(
  step: Plan.Step,
  progress: Plan.Progress,
  options: {
    readonly awakened: Awakened.Awakened
    readonly transport: Transport
    readonly route:
      | {
        readonly via: Write.Write.Via<unknown>
        readonly context: Write.Write.Via.Context
        readonly send: NonNullable<Route<Write.Write.SendError>["send"]>
      }
      | undefined
    readonly timeout: number | undefined
    readonly ifMissing: IfMissing
    readonly onProposal: (proposal: Proposal) => Effect.Effect<void>
  }
): Effect.fn.Return<ReadonlyArray<Hex> | undefined, Write.Write.SendError> {
  const { awakened, ifMissing, route, timeout, transport } = options
  const proposal = progress.safeTransactions?.[step.id]
  const bundle = progress.bundles[step.id]
  const submitted = progress.submitted[step.id] ?? []
  if (proposal !== undefined && transport.safe === undefined) {
    return yield* new PlanError.PlanError({
      reason: new PlanError.PlanAccountMismatch({
        actual: transport.signer.address,
        detail: `a Safe's owners sign the step "${step.id}", and this account is no Safe`
      }),
      ...transport.context,
      step: step.id
    })
  }
  if (proposal !== undefined && bundle === undefined) {
    yield* options.onProposal(proposal)

    return [...submitted, yield* executionOf(transport, proposal)]
  }

  if (submitted.length > 0) {
    if (ifMissing === "wait") return submitted
    const known = yield* knownOf(transport, submitted)
    // One bundle: its calls landed together, or not at all.
    if (bundle !== undefined && known.length < submitted.length) return undefined

    return known.length === 0 ? undefined : known
  }

  const reference = progress.references[step.id]
  if (reference !== undefined && route !== undefined) {
    return yield* follow(route.via, route.context, awakened, reference, timeout, ifMissing)
  }

  return bundle === undefined ? undefined : yield* followBundle(transport, bundle, { proposal, ifMissing })
})
