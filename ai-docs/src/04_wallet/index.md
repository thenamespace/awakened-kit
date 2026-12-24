---
title: "Using the NFT's wallet"
description: "Sending, signing, sponsored gas, locks, a key for the agent, and spending limits."
---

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
