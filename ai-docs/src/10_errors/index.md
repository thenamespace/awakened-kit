## Handling errors

Every failure is an `AwakenedError`. Its `reason._tag` says what happened, `code` is the same for logs, such as
`"NOT_HOLDER"`, `hint` says what to do about it, and `isRetryable` whether the same call can work later. There is one class for
each family:

| Family           | What failed                                                                                   |
| ---------------- | --------------------------------------------------------------------------------------------- |
| `AgentError`     | The agent or its NFT: no agent, one already, not the holder, a file that is broken or missing |
| `ChainError`     | The RPC, a reverted call, a transaction or its receipt                                        |
| `ConfigError`    | The client's setup: a chain, a contract, an option or the indexer                             |
| `IndexerError`   | The indexer: down, rate limited, behind the chain, or asked for what it does not have         |
| `InputError`     | A value you passed                                                                            |
| `NameError`      | A name: taken, invalid, not writable, or your issuer failed                                   |
| `NftWalletError` | The NFT's wallet: not created, locked, or a transfer that would lose the NFT                  |
| `PaymentError`   | An x402 payment: over the limit, refused, or with a lost answer                               |
| `PlanError`      | A plan that is stale, or for another chain or account                                         |
| `WalletError`    | The user's wallet: rejected, wrong chain, too little ETH or tokens                            |
| `ToolError`      | A tool or its manifest                                                                        |
| `SaleError`      | A listing or an order. From `@awakened-fun/sdk/SaleError`                                     |
| `JobError`       | A job in escrow. From `@awakened-fun/sdk/JobError`                                            |
| `SkillError`     | A skill. From `@awakened-fun/sdk/SkillError`                                                  |

- Check `error.reason._tag` rather than `error.code`: TypeScript then knows the reason's own fields.
- `Agent.getMany` does not reject for one NFT. Each answer has an `agent` or an `error`.
- A lookup that failed never looks like "no agent": `identity` is `null` only when the chain says so.
- Functions that can fail without waiting, such as `Nft.parse`, throw.
