import { env, waitUntil } from "cloudflare:workers"
import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Schema from "effect/Schema"

import { type Allowance, Visitors } from "./api/Visitors.ts"
import { makeApp } from "./app.ts"
import { Entry, LookCache } from "./look/LookCache.ts"
import { Settings } from "./Settings.ts"

// The most keys KV reads at once.
const maxKeys = 100

const decodeEntry = Schema.decodeUnknownOption(Entry)

const KvCache = Layer.succeed(LookCache, {
  read: (keys) =>
    Effect.forEach(
      Arr.chunksOf(Arr.dedupe(keys), maxKeys),
      (chunk) => Effect.tryPromise(() => env.LOOKS.get([...chunk], "json")),
      { concurrency: "unbounded" }
    ).pipe(
      Effect.map((answers) =>
        new Map(Arr.flatMap(answers, (answer) =>
          Arr.flatMap([...answer], ([key, value]) =>
            // An entry of an older version reads as none.
            Option.match(decodeEntry(value), { onNone: () => [], onSome: (entry) => [[key, entry] as const] }))))
      ),
      Effect.tapError(() => Effect.logWarning("the cache could not be read")),
      Effect.orElseSucceed(() => new Map())
    ),
  write: (entries) =>
    Effect.sync(() =>
      // After the answer: nobody waits for it, and it may fail.
      waitUntil(
        Promise.allSettled(
          Arr.map(
            entries,
            ({ entry, key, seconds }) => env.LOOKS.put(key, JSON.stringify(entry), { expirationTtl: seconds })
          )
        )
      )
    )
})

const limits = { answers: env.VISITORS, pictures: env.PICTURES } satisfies Record<Allowance, unknown>

const RateLimit = Layer.succeed(Visitors, {
  admit: (visitor, allowance) => Effect.promise(async () => (await limits[allowance].limit({ key: visitor })).success)
})

const FromEnv = Layer.effect(
  Settings,
  Effect.sync(() => {
    if (!env.ALCHEMY_API_KEY) throw new Error("ALCHEMY_API_KEY is not set. See the README.")

    return {
      alchemyKey: Redacted.make(env.ALCHEMY_API_KEY),
      openSeaKey: env.OPENSEA_API_KEY ? Redacted.make(env.OPENSEA_API_KEY) : null,
      ipfsGateway: env.IPFS_GATEWAY || undefined
    }
  })
)

export default { fetch: makeApp(Layer.mergeAll(KvCache, RateLimit, FromEnv)) }
