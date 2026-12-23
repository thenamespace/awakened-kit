import * as Effect from "effect/Effect"

import type * as Awakened from "../../Awakened.ts"
import type * as EffectName from "../../effect/Name.ts"
import type * as Name from "../../Name.ts"
import { askIssuer } from "./issuer.ts"
import { checkLabel } from "./label.ts"

const availabilities: ReadonlyArray<unknown> = ["free", "taken", "refused"] satisfies ReadonlyArray<Name.Availability>

/** @internal */
export const check = Effect.fn("Name.check")(function*<E>(
  awakened: Awakened.Awakened,
  options: { readonly issuer: EffectName.Issuer<E>; readonly label: string }
): Effect.fn.Return<Name.Availability, E | Name.check.ErrorType> {
  const context = { operation: "Name.check", account: awakened.account }
  const label = yield* checkLabel(options.label, context)

  return yield* askIssuer(
    "check",
    options.issuer.check(label),
    (answer) => availabilities.includes(answer),
    context
  )
})
