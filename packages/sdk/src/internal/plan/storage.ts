import * as Predicate from "effect/Predicate"
import * as Result from "effect/Result"

import type * as Plan from "../../Plan.ts"
import { progressFromJson, toJson } from "./schema.ts"

// Storage is a Promise interface so stores (`localStorage`, `fetch`, a database client) are written without Effect.

// Old plans that ended mostly answer a late `getProgress`, so the oldest go: a server would keep them until it ran out of
// memory, and a full `localStorage` would save nothing more, of unfinished plans too.
const oldest = (
  saved: Iterable<Plan.Progress>,
  ended: ReadonlyArray<Plan.Progress["status"]>,
  keep: number
): ReadonlyArray<string> =>
  [...saved]
    .filter(({ status }) => ended.includes(status))
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(keep)
    .map(({ plan }) => plan.id)

/**
 * Progress kept in memory, for one process.
 *
 * @internal
 */
export const memoryStorage = (): Plan.Storage => {
  const entries = new Map<string, Plan.Progress>()

  return {
    get: async (id) => entries.get(id),
    set: async (progress) => {
      entries.set(progress.plan.id, progress)
      if (progress.status !== "pending" && entries.size > 1000) {
        for (const id of oldest(entries.values(), ["completed", "failed"], 1000)) entries.delete(id)
      }
    },
    delete: async (id) => {
      entries.delete(id)
    },
    list: async () => [...entries.values()]
  }
}

/**
 * Progress kept in the browser's `localStorage`, all of it as one JSON object under `key`.
 *
 * @internal
 */
export const localStorage = (key: string): Plan.Storage => {
  // Node defines `localStorage` but leaves it undefined without a storage file. Fail on use, not when the client is
  // created, so server code can share the client's options.
  const store = (): Storage => {
    const storage: unknown = Reflect.get(globalThis, "localStorage")
    if (!Predicate.isObject(storage)) throw new Error("localStorage is not available in this environment")

    return globalThis.localStorage
  }
  // Each entry is one progress's own JSON, so an entry another version wrote fails alone when read.
  const read = (): Record<string, string> => {
    const parsed: unknown = JSON.parse(store().getItem(key) ?? "{}")

    return Predicate.isObject(parsed) ?
      Object.fromEntries(
        Object.entries(parsed).filter((entry): entry is [string, string] => Predicate.isString(entry[1]))
      ) :
      {}
  }
  const write = (entries: Record<string, string>) => store().setItem(key, JSON.stringify(entries))
  // An entry that another version wrote is left out, and fails when it is asked for by its id.
  const readable = (entries: Record<string, string>) =>
    Object.values(entries).flatMap((text) => {
      const progress = progressFromJson(text)

      return Result.isSuccess(progress) ? [progress.success] : []
    })

  return {
    get: async (id) => {
      const text = read()[id]

      return text === undefined ? undefined : Result.getOrThrow(progressFromJson(text))
    },
    set: async (progress) => {
      const entries = { ...read(), [progress.plan.id]: toJson(progress) }
      const old = progress.status === "completed" ? oldest(readable(entries), ["completed"], 50) : []
      write(Object.fromEntries(Object.entries(entries).filter(([id]) => !old.includes(id))))
    },
    delete: async (id) => {
      const { [id]: _removed, ...rest } = read()
      write(rest)
    },
    list: async () => readable(read())
  }
}
