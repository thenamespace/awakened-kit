import * as Effect from "effect/Effect"

import type * as NftSource from "../../NftSource.ts"
import type * as NftSourceError from "../../NftSourceError.ts"

/**
 * One page of a list that takes several requests to read, one per group of collections. The cursor is the group's number and the
 * provider's own cursor in it: `2:LXBrPTEw`.
 *
 * @internal
 */
export const pageOf = Effect.fnUntraced(function*<Group>(
  groups: readonly [Group, ...ReadonlyArray<Group>],
  cursor: string | undefined,
  load: (
    group: Group,
    cursor: string | undefined
  ) => Effect.Effect<NftSource.NftSource.Page, NftSourceError.NftSourceError>
): Effect.fn.Return<NftSource.NftSource.Page, NftSourceError.NftSourceError> {
  const [, position = "0", inner = ""] = /^(\d+):(.*)$/su.exec(cursor ?? "") ?? []
  const index = Number(position)
  const page = yield* load(groups[index] ?? groups[0], inner === "" ? undefined : inner)
  const next = page.cursor
    ? `${index}:${page.cursor}`
    : index + 1 < groups.length
    ? `${index + 1}:`
    : null

  return { items: page.items, cursor: next }
})
