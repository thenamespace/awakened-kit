import type { Awakened, Name } from "@awakened-fun/sdk"
import { Name as PromiseName } from "@awakened-fun/sdk"
import type { Name as EffectName } from "@awakened-fun/sdk/effect"
import { Effect } from "effect"
import { describe, expect, it } from "tstyche"

declare const awakened: Awakened.Awakened

describe("Name.Issuer", () => {
  it("is made of promises in the Promise API and of effects in the Effect API", () => {
    expect<Name.Issuer>().type.not.toBeAssignableTo<EffectName.Issuer>()
    expect<EffectName.Issuer>().type.not.toBeAssignableTo<Name.Issuer>()
    expect(PromiseName.check).type.not.toBeCallableWith(awakened, {
      label: "momo",
      issuer: {
        find: () => Effect.succeed(null),
        check: () => Effect.succeed("free"),
        issue: () => Effect.succeed("momo.example.eth")
      }
    })
  })

  it("takes methods that ignore what they are given", () => {
    expect<Name.Issuer>().type.toBeAssignableFrom({
      parent: "example.eth",
      find: async () => null,
      check: async () => "free" as const,
      issue: async () => "momo.example.eth"
    })
  })
})
