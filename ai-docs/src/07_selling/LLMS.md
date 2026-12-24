# Selling and buying an agent

Whoever gets the NFT gets its agents and its wallet, with all that is in it. Some of the seller's settings stay:

| After a sale on any market                | What happens to it                                                              |
| ----------------------------------------- | ------------------------------------------------------------------------------- |
| Control of the agent and the NFT's wallet | Moves at once                                                                   |
| Accounts and delegates the seller let in  | Lose their access                                                               |
| The payment address                       | **Stays the seller's**, unless it is the NFT's own wallet                       |
| Allowances from the NFT's wallet          | **Stay open**: others can still take from it                                    |
| The agent's file and name                 | Stay. Whoever runs that server or issued that name decides what becomes of them |

- **What is in the NFT's wallet is sold too.** Take out what you want to keep first.
- Taking a listing off a website does not end it: whoever kept the order can still buy with it. `Sale.cancel` ends it, and
  costs gas. A new price does not end the old listing either.
- **Without `expect`, the seller can empty the NFT's wallet just before somebody buys it.** `expect` needs a wallet with
  atomic batches, or an agent that buys with its own wallet. It does not work while the NFT's wallet is locked.
- Somebody who bought without the SDK sends `Sale.reset({ nft })`, which removes the seller's settings.
- `OpenSea.make` serves Ethereum, Base and Robinhood Chain, and no testnets. Its API key belongs on a server. In a web page,
  pass the `url` of a proxy that adds the key.

## Showing a buyer what they get

Read what comes with the NFT and what stays with the seller, and show it before the
buyer pays.

```ts
import type { Awakened, Nft } from "@awakened-fun/sdk"
import * as Sale from "@awakened-fun/sdk/Sale"

const usdc = "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48"

export const program = async (awakened: Awakened.Awakened, nft: Nft.Nft) => {
  // It reads the wallet's whole history. On a public RPC that can take half a minute,
  // so show the page first.
  const { comesWith, staysWithSeller, warnings } = await Sale.getReport(awakened, {
    nft,
    // Only what you name is looked for in the NFT's wallet.
    tokens: [usdc]
  })

  return {
    native: comesWith.native,
    usdc: comesWith.tokens[0]?.amount ?? 0n,
    stillPaid: staysWithSeller.paymentAddresses,
    // Written for people. `code` is what your own code tells them apart by.
    notes: warnings.map(({ code, message }) => ({ code, message }))
  }
}
```

## Selling on OpenSea

List the NFT with its agent. The seller signs the listing for free. Only the first one
in a collection needs a transaction, for the market's approval.

```ts
import { type Awakened, type Nft, Write } from "@awakened-fun/sdk"
import * as OpenSea from "@awakened-fun/sdk/OpenSea"
import * as Sale from "@awakened-fun/sdk/Sale"
import { parseEther } from "viem"

export const program = async (awakened: Awakened.Awakened, nft: Nft.Nft) => {
  // In a web page, pass `url` with your proxy and leave the key on the server.
  const orders = OpenSea.make({ apiKey: process.env["OPENSEA_API_KEY"] })

  const { value: listing } = await Write.send(
    awakened,
    // `lock: true` would lock the NFT's wallet for as long as the listing.
    Sale.list({ nft, orders, price: parseEther("6"), days: 7 })
  )

  // Costs gas, and is the only way to end a listing before its time.
  const cancel = Sale.cancel({ listing })

  return { listing, cancel }
}
```

## Buying an agent

Buy the NFT only when what was in its wallet is still there, and take over the
agent's payments.

```ts
import { type Awakened, type Nft, Payments, Write } from "@awakened-fun/sdk"
import * as Sale from "@awakened-fun/sdk/Sale"
import * as SaleError from "@awakened-fun/sdk/SaleError"

const usdc = "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48"

export const program = async (awakened: Awakened.Awakened, nft: Nft.Nft, orders: Sale.Orders) => {
  // The price, the currency and the seller come from the order the seller signed, not
  // from the market's words.
  const listing = await Sale.getListing(awakened, { nft, orders })
  if (listing === null) return "not for sale"

  const { comesWith } = await Sale.getReport(awakened, { nft, tokens: [usdc] })

  try {
    // It also stops the payments to the seller and closes the open allowances.
    await Write.send(awakened, Sale.buy({ listing, orders, expect: comesWith }))
  } catch (error) {
    // The seller took something out. The purchase was undone, and nothing was paid.
    if (SaleError.isSaleError(error) && error.reason._tag === "ContentGone") return "changed"
    throw error
  }

  // The agent is paid nowhere now. This pays it into the NFT's wallet.
  await Write.send(awakened, Payments.set({ nft }))

  return "bought"
}
```

## More examples

- **[Keeping listings on your own server](./10_own-order-book.ts)**:
  An order book keeps orders and signatures, and never holds an NFT or money. Write its
  four functions, and `Sale` works with it as with OpenSea.
