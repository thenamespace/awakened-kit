---
title: "Stability"
description: "Which modules are stable, unstable or experimental, and what each word promises."
---

Every export says in its docs how much it can still change:

| Label          | What can change                                                  | Modules                                                                                                                                                                  |
| -------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `stable`       | Breaks only in a new major version                               | `Awakened`, `Nft`, `Agent`, `Identity`, `AgentFile`, `NftWallet`, `Payments`, `Name`, `Metadata`, `Delegate`, `Write`, `Plan`, `Indexer`, `Deployments`, and every error |
| `unstable`     | Can break in a minor version, and the release notes say so       | `Endpoints`, `Event`, `Reviews`, `Reputation`, `Tools`, `X402`, `Sale`, `OpenSea`, `NftWalletAccess`, `AdapterScan`, `InteropAddress`, `Verification`, `Wagmi`           |
| `experimental` | Can break or go in any version. Pin the exact version to use one | `Budget`, `Claim`, `Jobs`, `Risk`, `Skills`, `Validation`                                                                                                                |

- Some functions differ from their module. `Agent.find`, `Agent.findAll`, `Agent.verify`, `NftWallet.getExposure` and
  `NftWallet.sponsoredVia` are `unstable`, and so is `Deployments.sepolia`: contracts on a testnet can be replaced. `X402.verifyPayee` and `X402.delegatePayee` are `experimental`.
- An error keeps its name, its code and its fields, also when the function that fails with it is not stable.
- New errors, codes and other union members can come in any version, so give a `switch` a default.
