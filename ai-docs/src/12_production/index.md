## Running in production

- **RPC**: pass `transports` for each chain you use. A chain without one uses its public RPC, which is rate limited.
  `publicRpc: false` makes the call fail instead.
- **Requests**: reads at the same time share one multicall, so make one client and share it.
- **Indexer**: `AdapterScan.make()` is the default. It is a free service of others, without a promise to stay up. The chain
  confirms every agent it names. `Indexer.fromPromise` takes an index of your own. `indexer: null` reads the adapter's events instead,
  which many public RPCs refuse, and `Agent.find` then fails.
- **Forks**: an indexer of the real chain knows nothing of your local fork, and its answers can hide an agent you registered
  there. Pass `indexer: null`, or an `Indexer.fromPromise` of your own.
- **Files**: IPFS and Arweave load through free public gateways, `ipfs.filebase.io` and `arweave.net`. They limit how often you
  may ask, and such services end. Pass `gateways: { ipfs, arweave }` with your own.
- **Servers**: whoever holds an NFT chooses the URLs of its file, its servers and its name's gateways, and they can lead into
  your network. Pass the client a `fetch` that refuses private addresses, after each redirect too. All of them go through it.
- **Testnets**: an NFT on Sepolia costs nothing. A client of a real network refuses one unless you give Sepolia a transport.
- **Keys**: keep the API keys of RPCs and OpenSea on a server. An error leaves the key out of an RPC's URL, in its message, its
  JSON and its `cause`.
- **Caching**: the SDK keeps no answers. Cache answers under `Awakened.cacheKey(awakened)`, and drop an NFT's after a write.
- **Cancelling**: Promise functions that make requests take a `signal`.
