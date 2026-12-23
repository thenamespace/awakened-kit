---
"@awakened/sdk": minor
---

Initial release.

- `Agent`, `Identity`, `NftWallet`, `Payments`, `Name`, `Metadata`, `Delegate` and `AgentFile` turn an NFT into an agent and
  manage it. `@awakened/sdk/Claim` claims an identity without registering it.
- `Write.send` sends any of them together, in one approval when the wallet can batch.
- `AdapterScan` and `Indexer` find the agents an NFT has.
- `@awakened/sdk/effect` has the same functions as effects, each with its exact errors and a span.
