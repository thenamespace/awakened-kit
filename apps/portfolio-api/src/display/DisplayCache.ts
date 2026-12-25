import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"
import * as Schema from "effect/Schema"

import { Display } from "../api/models.ts"

/** `null` for an NFT nothing could say anything about, so it is not asked for again at once. */
export const Entry = Schema.Struct({ display: Schema.NullOr(Display) })
export type Entry = typeof Entry["Type"]

/** Keeps how NFTs look, for every visitor. It is a help, so it never fails: without an answer, everything is read again. */
export class DisplayCache extends Context.Service<DisplayCache, {
  readonly read: (keys: ReadonlyArray<string>) => Effect.Effect<ReadonlyMap<string, Entry>>
  readonly write: (
    entries: ReadonlyArray<{ readonly key: string; readonly entry: Entry; readonly seconds: number }>
  ) => Effect.Effect<void>
}>()("portfolio-api/DisplayCache") {}
