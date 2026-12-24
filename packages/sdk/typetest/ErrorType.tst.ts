import type { ChainError, ConfigError, IndexerError, InputError, NameError, Nft } from "@awakened-fun/sdk"
import { Identity, Name, Write } from "@awakened-fun/sdk/effect"
import type { Effect } from "effect"
import { describe, expect, it } from "tstyche"

declare const nft: Nft.Nft

interface ApiDown {
  readonly _tag: "ApiDown"
}

describe("the errors of the Effect API", () => {
  it("are the ones a read can have", () => {
    expect<Effect.Error<ReturnType<typeof Identity.get>>>().type.toBe<
      ChainError.ChainError | ConfigError.ConfigError | IndexerError.IndexerError | InputError.InputError
    >()
  })

  it("are those of the write and of any send, for a send", () => {
    const sent = Write.send(Identity.register({ nft, fileUrl: "" }))

    expect<Effect.Error<typeof sent>>().type.toBe<
      IndexerError.IndexerError | InputError.InputError | Write.Write.SendError
    >()
  })

  it("have the issuer's own", () => {
    const issuer = {} as Name.Issuer<ApiDown>
    const checked = Name.check({ issuer, label: "momo" })

    expect<Effect.Error<typeof checked>>().type.toBe<ApiDown | NameError.NameError>()
    expect<Name.Issuer<ApiDown>>().type.not.toBeAssignableTo<Name.Issuer>()
  })

  it("have the upload's own", () => {
    const upload = {} as Identity.Upload<ApiDown>

    expect(Identity.register({ nft, file: {}, upload })).type.toBe<
      Write.Write<Identity.Registered, ApiDown | Identity.register.ErrorType>
    >()
    expect(Identity.register({ nft, file: {} })).type.toBe<
      Write.Write<Identity.Registered, Identity.register.ErrorType>
    >()
    expect(Identity.register).type.not.toBeCallableWith({ nft, file: {}, fileUrl: "" })
  })

  it("have none of an issuer that is not there", () => {
    const read = Name.get({ nft })

    expect<Effect.Error<typeof read>>().type.toBe<Name.get.ErrorType>()
  })
})
