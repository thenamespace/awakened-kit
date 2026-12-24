# Using the NFT's wallet

An NFT has a wallet of its own (ERC-6551). Its address exists before the wallet is created, and can receive money then.

- Who holds the NFT controls the wallet. After a sale that is the buyer, with everything in it.
- The holder sends the transaction and pays the gas. The money comes from the NFT's wallet.
- `NftWallet.send` takes `calls` for any contracts, `transferToken` sends a token and `transferNft` another NFT.
- An NFT inside its own wallet is lost for good. A transfer that would do that fails with `OwnershipCycle`.
- **A signature can move money.** A permit or an order spends what the wallet has. Tell the holder that they sign for the
  NFT's wallet, because their own wallet app cannot.

| A lock stops                      | A lock does not stop                                                                                   |
| --------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Every send from the wallet        | Payments the holder signs: USDC and other tokens pay out for a signature (ERC-3009, ERC-2612, Permit2) |
| New permissions, and another lock | An address that may take tokens from the wallet already. It still can after the sale                   |

Two ways let an agent that runs alone pay:

- `Budget` is the safer one. The holder allows an amount each period, in their own wallet. The money comes from that wallet,
  so a budget does not end when the NFT is sold. Few wallets can do it: MetaMask can since 13.23.
- `NftWalletAccess` lets a key use the NFT's wallet. The key can then take all that is in it and sign for it. Keep little in
  the wallet.

## Sending from the NFT's wallet

Send native money, a token or another NFT out of the wallet, or make any other
call as the agent.

```ts
import { type Awakened, type Nft, NftWallet, Write } from "@awakened-fun/sdk"
import type { Address } from "viem"

const usdc = "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48"

export const program = async (awakened: Awakened.Awakened, nft: Nft.Nft, friend: Address) => {
  const { native, tokens } = await NftWallet.getBalances(awakened, { nft, tokens: [usdc] })

  // A wallet nobody created yet is created first, in the same send.
  await Write.send(awakened, [
    // Amounts are in the smallest unit: wei here, and millionths of a USDC below.
    NftWallet.send({ nft, to: friend, value: native / 2n }),
    NftWallet.transferToken({ nft, token: usdc, to: friend, amount: tokens[0]?.amount ?? 0n })
  ])

  // Any write can come from the NFT's wallet, so that the agent is the sender.
  const ping = Write.fromCalls({ chainId: nft.chainId, calls: [{ to: friend, data: "0x" }] })

  return await Write.send(awakened, ping, { via: NftWallet.via({ nft }) })
}
```

## Signing as the agent

The holder signs for the NFT's wallet, for a login or an order. Applications check
it like the signature of any smart account (ERC-1271, or ERC-6492 before the
wallet exists).

```ts
import { type Awakened, type Nft, NftWallet } from "@awakened-fun/sdk"
import { hashMessage } from "viem"

export const program = async (awakened: Awakened.Awakened, nft: Nft.Nft) => {
  // Your server makes a new code for each login and takes it once, or whoever sees the
  // signature can log in with it too.
  const message = "Log in to example.com with the code 8f3a1c"

  // Free, and it needs no transaction. Use `NftWallet.signTypedData` for EIP-712.
  const signature = await NftWallet.signMessage(awakened, { nft, message })

  // The other side. It stops being valid when the NFT gets another holder.
  return await NftWallet.isValidSignature(awakened, { nft, hash: hashMessage(message), signature })
}
```

## More examples

- **[Paying the gas for your users](./10_sponsoring.ts)**:
  Send any write from the NFT's wallet while your application pays (ERC-4337). The
  holder signs and needs no ETH.
- **[Locking the wallet and showing who can take from it](./11_locking.ts)**:
  A lock promises a buyer that the holder does not empty the wallet first. Nobody can
  end it early, the holder neither.
- **[Letting an agent use its wallet with a key of its own](./12_agent-key.ts)**:
  For an agent that runs alone. The key can take everything in the NFT's wallet, so
  keep little in it.
- **[Giving an agent a spending limit](./13_budget.ts)**:
  The holder allows an amount each period, once, in their own wallet (ERC-7715). The
  agent then spends from it with its own key (ERC-7710).
