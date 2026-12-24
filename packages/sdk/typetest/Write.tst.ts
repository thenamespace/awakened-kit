import type { Awakened, ChainError, InputError, Nft, Plan, Write } from "@awakened-fun/sdk"
import { Identity, NftWallet, Payments, Write as PromiseWrite } from "@awakened-fun/sdk"
import { type Awakened as EffectAwakened, Write as EffectWrite } from "@awakened-fun/sdk/effect"
import type { Effect } from "effect"
import { describe, expect, it } from "tstyche"

declare const register: Write.Write<bigint, InputError.InputError>
declare const call: Write.Write<void, ChainError.ChainError>
declare const plan: Plan.Plan
declare const awakened: Awakened.Awakened
declare const nft: Nft.Nft
declare const route: Write.Write.Via<InputError.InputError>

describe("Write.Success", () => {
  it("is a write's value, a tuple of values for a tuple, and what its writes return for a plan", () => {
    expect<Write.Write.Success<typeof register>>().type.toBe<bigint>()
    expect<Write.Write.Success<readonly [typeof register, typeof call]>>().type.toBe<[bigint, void]>()
    expect<Write.Write.Success<Plan.Plan<bigint>>>().type.toBe<bigint>()
    expect<Write.Write.Success<Plan.Plan>>().type.toBe<void>()
  })
})

describe("Write.Error", () => {
  it("is a write's errors, their union for a tuple, and none for a plan", () => {
    expect<Write.Write.Error<typeof register>>().type.toBe<InputError.InputError>()
    expect<Write.Write.Error<readonly [typeof register, typeof call]>>().type.toBe<
      InputError.InputError | ChainError.ChainError
    >()
    expect<Write.Write.Error<Plan.Plan>>().type.toBe<never>()
  })
})

describe("Write.send", () => {
  it("types the value and errors of what it sends", () => {
    expect(EffectWrite.send([register, call])).type.toBeAssignableTo<
      Effect.Effect<Write.Write.Result<[bigint, void]>, InputError.InputError | Write.Write.SendError, unknown>
    >()
    expect(EffectWrite.send(plan)).type.toBe<
      Effect.Effect<Write.Write.Result<void>, Write.Write.SendError, EffectAwakened.Awakened>
    >()
  })

  it("returns a tuple of values for a tuple of writes in the Promise API", () => {
    expect(PromiseWrite.send(awakened, [register, call])).type.toBe<Promise<Write.Write.Result<[bigint, void]>>>()
  })

  it("returns what each step of awakening an NFT gives, in order", () => {
    const writes = [
      Identity.register({ nft, fileUrl: "" }),
      NftWallet.create({ nft }),
      Payments.clear({ nft })
    ] as const

    expect(PromiseWrite.send(awakened, writes)).type.toBe<
      Promise<Write.Write.Result<[Identity.Registered, NftWallet.Created, void]>>
    >()
  })

  it("returns the same for a plan `prepare` made", () => {
    const writes = [register, call] as const
    const prepared = PromiseWrite.prepare(awakened, writes)

    expect(prepared).type.toBe<Promise<Plan.Plan<[bigint, void]>>>()
    expect(PromiseWrite.send(awakened, {} as Awaited<typeof prepared>)).type.toBe<
      Promise<Write.Write.Result<[bigint, void]>>
    >()
    expect<Plan.Plan>().type.toBeAssignableFrom<Plan.Plan<bigint>>()
    expect<Plan.Plan<bigint>>().type.not.toBeAssignableFrom<Plan.Plan<string>>()
  })

  it("returns one value per write for a list of any length", () => {
    const writes = [1n, 2n].map(() => register)

    expect(PromiseWrite.send(awakened, writes)).type.toBe<Promise<Write.Write.Result<Array<bigint>>>>()
  })

  it("adds a route's errors to the Effect API's only when it is passed as `via`", () => {
    expect(EffectWrite.send(call)).type.toBeAssignableTo<
      Effect.Effect<Write.Write.Result<void>, Write.Write.SendError, unknown>
    >()
    expect(EffectWrite.send(call, { via: route })).type.not.toBeAssignableTo<
      Effect.Effect<Write.Write.Result<void>, Write.Write.SendError, unknown>
    >()
    expect(EffectWrite.send(call, { via: route })).type.toBeAssignableTo<
      Effect.Effect<Write.Write.Result<void>, InputError.InputError | Write.Write.SendError, unknown>
    >()
  })
})
