import type {
  ChainError,
  ConfigError,
  IndexerError,
  InputError,
  Name as RootName,
  NameError,
  Nft,
  Write as RootWrite
} from "@awakened/sdk"
import { Identity, Name, Write } from "@awakened/sdk/effect"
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
      IndexerError.IndexerError | InputError.InputError | RootWrite.Write.SendError
    >()
  })

  it("have the issuer's own", () => {
    const issuer = {} as Name.Issuer<ApiDown>
    const checked = Name.check({ issuer, label: "momo" })

    expect<Effect.Error<typeof checked>>().type.toBe<ApiDown | NameError.NameError>()
    expect<Name.Issuer<ApiDown>>().type.not.toBeAssignableTo<Name.Issuer>()
  })

  it("have none of an issuer that is not there", () => {
    const read = Name.get({ nft })

    expect<Effect.Error<typeof read>>().type.toBe<RootName.get.ErrorType>()
  })
})
