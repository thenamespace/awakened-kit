import * as Effect from "effect/Effect"
import * as Inspectable from "effect/Inspectable"
import * as Pipeable from "effect/Pipeable"
import * as Predicate from "effect/Predicate"
import * as Schema from "effect/Schema"

import type * as NftSource from "../../NftSource.ts"
import * as NftSourceError from "../../NftSourceError.ts"
import * as OwnedNft from "../../OwnedNft.ts"

// The public interface declares the same key (`NftSource.ts`).
const TypeId = "~@awakened-fun/widget/NftSource" as const

// Not enumerable on the value, so inspecting a source never shows it.
const ListKey = "~@awakened-fun/widget/NftSource/list" as const

const Page = Schema.Struct({
  items: Schema.Array(OwnedNft.OwnedNft),
  cursor: Schema.NullOr(Schema.String).pipe(Schema.withDecodingDefault(Effect.succeed(null)))
})

const decodePage = Schema.decodeUnknownEffect(Page)

/**
 * One page of a source, checked.
 *
 * @internal
 */
export type CheckedPage = typeof Page["Type"]

type List = (
  query: NftSource.NftSource.Query,
  context: NftSource.NftSource.Context
) => Effect.Effect<CheckedPage, NftSourceError.NftSourceError>

const Proto = {
  ...Pipeable.Prototype,
  ...Inspectable.BaseProto,
  [TypeId]: TypeId,
  toJSON(this: NftSource.NftSource) {
    return { _id: "NftSource", id: this.id, chains: this.chains }
  }
}

/** @internal */
export const isNftSource = (u: unknown): u is NftSource.NftSource => Predicate.hasProperty(u, TypeId)

/** @internal */
export const make = (adapter: NftSource.NftSource.Adapter): NftSource.NftSource => {
  const list: List = (query, context) =>
    Effect.flatMap(
      adapter.list(query, context),
      (page) =>
        Effect.mapError(decodePage(page), ({ message }) =>
          new NftSourceError.NftSourceError({
            code: "RESPONSE_INVALID",
            source: adapter.id,
            chainId: query.chainId,
            detail: message
          }))
    )
  const self = Object.create(Proto)
  self.id = adapter.id
  self.chains = adapter.chains
  Object.defineProperty(self, ListKey, { value: list })

  return Object.freeze(self)
}

/** @internal */
export const fromPromise = (adapter: NftSource.NftSource.PromiseAdapter): NftSource.NftSource =>
  make({
    id: adapter.id,
    chains: adapter.chains,
    list: (query, context) =>
      Effect.tryPromise({
        try: (signal) => adapter.list(query, { ...context, signal }),
        catch: (cause) =>
          cause instanceof NftSourceError.NftSourceError
            ? cause
            : new NftSourceError.NftSourceError({
              code: "SOURCE_UNAVAILABLE",
              source: adapter.id,
              chainId: query.chainId,
              cause
            })
      })
  })

/**
 * Asks a source for one page.
 *
 * @internal
 */
export const ask = (source: NftSource.NftSource, ...parameters: Parameters<List>): ReturnType<List> =>
  (source as unknown as { readonly [ListKey]: List })[ListKey](...parameters)
