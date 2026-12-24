import { Awakened, Name, NameError } from "@awakened-fun/sdk"
import { Awakened as EffectAwakened, Name as EffectName } from "@awakened-fun/sdk/effect"
import { assert, describe, it } from "@effect/vitest"
import { Data, Effect } from "effect"
import { mainnet } from "viem/chains"

const awakened = Awakened.make({ chain: mainnet })

class ApiDown extends Data.TaggedError("ApiDown") {}

const issuerWith = (check: Name.Issuer["check"]): Name.Issuer => ({
  parent: "example.eth",
  find: () => Promise.resolve(null),
  check,
  issue: () => Promise.reject(new Error("unused"))
})

const refusal = (issuer: Name.Issuer, label: string) =>
  Effect.promise(() => Name.check(awakened, { issuer, label }).then(() => undefined, (error: unknown) => error))

describe("Name.check", () => {
  it.effect("asks the issuer about a label, emoji included", () =>
    Effect.gen(function*() {
      const issuer = issuerWith((label) => Promise.resolve(label === "🐵momo" ? "free" : "taken"))

      assert.strictEqual(yield* Effect.promise(() => Name.check(awakened, { issuer, label: "🐵momo" })), "free")
      assert.strictEqual(yield* Effect.promise(() => Name.check(awakened, { issuer, label: "momo" })), "taken")
    }))

  it.effect.each([
    { title: "capitals, with the form ENS stores", label: "Momo", expected: { suggestion: "momo" } },
    { title: "a name with a dot", label: "momo.eth", expected: {} },
    { title: "an empty label", label: "", expected: {} },
    { title: "a space", label: "mo mo", expected: {} }
  ])("refuses $title, without asking the issuer", ({ expected, label }) =>
    Effect.gen(function*() {
      const asked: Array<string> = []
      const issuer = issuerWith((label) => {
        asked.push(label)

        return Promise.resolve("free")
      })

      const error = yield* refusal(issuer, label)

      assert.instanceOf(error, NameError.NameError)
      assert.deepInclude(error.reason, { _tag: "InvalidName", input: label, ...expected })
      assert.deepStrictEqual(asked, [])
    }))

  it.effect("keeps an Awakened error of the issuer, and wraps any other", () =>
    Effect.gen(function*() {
      const taken = new NameError.NameError({ reason: new NameError.LabelTaken({ label: "momo" }) })
      const offline = new Error("offline")

      const kept = yield* refusal(issuerWith(() => Promise.reject(taken)), "momo")
      const wrapped = yield* refusal(issuerWith(() => Promise.reject(offline)), "momo")

      assert.strictEqual(kept, taken)
      assert.instanceOf(wrapped, NameError.NameError)
      assert.deepInclude(wrapped.reason, { _tag: "IssuerFailed", method: "check", cause: offline })
    }))

  it.effect("keeps the error of an issuer of effects", () =>
    Effect.gen(function*() {
      const issuer: EffectName.Issuer<ApiDown> = {
        parent: "example.eth",
        find: () => Effect.succeed(null),
        check: () => Effect.fail(new ApiDown()),
        issue: () => Effect.succeed("")
      }

      const error = yield* Effect.flip(EffectName.check({ issuer, label: "momo" })).pipe(
        Effect.provide(EffectAwakened.layer({ chain: mainnet }))
      )

      assert.strictEqual(error._tag, "ApiDown")
    }))

  it.effect("does not take an answer of another shape for one", () =>
    Effect.gen(function*() {
      const issuer: EffectName.Issuer = {
        parent: "example.eth",
        find: () => Effect.succeed(null),
        check: () => Effect.succeed(JSON.parse(`"maybe"`)),
        issue: () => Effect.succeed("")
      }

      const error = yield* Effect.flip(EffectName.check({ issuer, label: "momo" })).pipe(
        Effect.provide(EffectAwakened.layer({ chain: mainnet }))
      )

      assert.strictEqual(error.code, "ISSUER_FAILED")
    }))
})
