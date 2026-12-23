import * as Effect from "effect/Effect"

import type * as Awakened from "../../Awakened.ts"
import type * as AwakenedError from "../../AwakenedError.ts"
import type * as EffectName from "../../effect/Name.ts"
import type * as Name from "../../Name.ts"
import { askIssuer } from "./issuer.ts"
import { checkLabel } from "./label.ts"

const availabilities: ReadonlyArray<unknown> = ["free", "taken", "refused"] satisfies ReadonlyArray<Name.Availability>

/** @internal */
export const check = Effect.fnUntraced(function*(
  awakened: Awakened.Awakened,
  options: { readonly issuer: EffectName.Issuer; readonly label: string }
): Effect.fn.Return<Name.Availability, AwakenedError.AwakenedError> {
  const context = { operation: "Name.check", account: awakened.account }
  const label = yield* checkLabel(options.label, context)

  return yield* askIssuer(
    "check",
    options.issuer.check(label),
    (answer) => availabilities.includes(answer),
    context
  )
})
