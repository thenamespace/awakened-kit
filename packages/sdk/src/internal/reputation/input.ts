import * as Effect from "effect/Effect"

import type * as AwakenedError from "../../AwakenedError.ts"
import type * as InputError from "../../InputError.ts"
import { invalidArgument } from "../errors/invalidArgument.ts"

/**
 * The registry's two tags. An empty one means none.
 *
 * @internal
 */
export const requireTags = (
  tags: ReadonlyArray<string> | undefined,
  context: AwakenedError.Context
): Effect.Effect<readonly [first: string, second: string], InputError.InputError> => {
  const [first = "", second = "", ...rest] = tags ?? []

  return rest.length === 0
    ? Effect.succeed([first, second])
    : Effect.fail(invalidArgument("tags", tags, "the registry takes two at most", context))
}
