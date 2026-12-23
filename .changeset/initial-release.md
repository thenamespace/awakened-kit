---
"@awakened/sdk": minor
---

Initial release.

- `Agent`, `Identity`, `NftWallet`, `Payments`, `Name`, `Metadata`, `Delegate` and `AgentFile` turn an NFT into an agent and
  manage it. `@awakened/sdk/Claim` claims an identity without registering it.
- `Write.send` sends any of them together, in one approval when the wallet can batch.
- `Agent.verify` checks that an agent's ID, file, wallet, name and payment address belong together.
- `Agent.find` and `Agent.findAll` search agents by holder, collection, words or ID. `AdapterScan` is the ready indexer,
  and `Indexer` makes one of your own.
- `@awakened/sdk/effect` has the same functions as effects, each with its exact errors and a span.
