## Sending writes

A function that writes returns a value, and nothing happens until `Write.send` sends it. Everything about sending is the same
for every write:

- Each call is simulated before the wallet opens, so a send that would fail costs nothing.
- Several writes for one chain share one transaction when the wallet has atomic batches (EIP-5792), up to 10 calls. Other
  wallets get one transaction per call, in order. `mode: "batch"` fails instead of splitting, and `mode: "sequential"` never
  batches.
- MetaMask may first ask the holder to upgrade their account. If they refuse, the calls go one by one.
- Transactions from a Safe wait until its owners signed.
- `{ via: NftWallet.via({ nft }) }` sends as the NFT's own wallet, so the agent is the sender.
- `{ value, hash, receipts }` comes back once the transactions are confirmed. `value` is what the writes made, such as the new
  `agentId`. For a list of writes it is a list.
