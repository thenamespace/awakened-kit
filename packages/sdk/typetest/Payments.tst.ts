import type { Payments } from "@awakened-fun/sdk"
import { describe, expect, it } from "tstyche"
import type { Account, Chain, LocalAccount, Transport, WalletClient } from "viem"

describe("Payments.Signer", () => {
  it("takes viem's local accounts and wallet clients with an account", () => {
    expect<LocalAccount>().type.toBeAssignableTo<Payments.Signer>()
    expect<WalletClient<Transport, Chain, Account>>().type.toBeAssignableTo<Payments.Signer>()
  })

  it("refuses a wallet client without an account, which would not know who signs", () => {
    expect<WalletClient<Transport, Chain, undefined>>().type.not.toBeAssignableTo<Payments.Signer>()
  })
})
