---
title: "Selling and buying an agent"
description: "What comes with the NFT and what stays with the seller, listings, safe purchases, OpenSea and your own order book."
---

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
