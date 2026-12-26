# @awakened-fun/sdk

## 0.1.0

### Minor Changes

- [`446ecbf`](https://github.com/thenamespace/awakened-kit/commit/446ecbfc9376c557a0e8e37ae7120fd6bb0adb53) Thanks [@envoy1084](https://github.com/envoy1084)! - Initial release.
  
  - `Agent`, `Identity`, `NftWallet`, `Payments`, `Name`, `Metadata`, `Delegate` and `AgentFile` turn an NFT into an agent and
    manage it. `@awakened-fun/sdk/Claim` claims an identity without registering it.
  - `Write.send` sends any of them together, in one approval when the wallet can batch.
  - `Write.prepare` shows what a write sends, and which signatures it needs, before the wallet opens. Sending that plan
    returns what the write returns.
  - `NftWallet.send`, `transferToken` and `transferNft` spend what the NFT's own wallet has.
    `NftWallet.via` sends any write as that wallet, and `signMessage` and `signTypedData` sign for it.
  - `NftWallet.sponsoredVia` does that while your server, or an ERC-4337 bundler and its paymaster, pays the gas.
  - `NftWallet.lock` locks that wallet for a time, for a sale, and `NftWallet.getExposure` lists who can take from it anyway.
  - `@awakened-fun/sdk/NftWalletAccess` lets an agent's own key use that wallet, with full control.
  - `@awakened-fun/sdk/Budget` lets an agent spend an amount of a token each day from the holder's own wallet, when the wallet
    can do that (ERC-7715).
  - `Agent.verify` checks that an agent's ID, file, wallet, name and payment address belong together.
  - `Reviews` stars, rates and comments on agents, and counts the reviews without those of the agent's own holder.
  - `Reputation` gives and reads feedback in ERC-8004's registry, the same way.
  - `Validation` reads the checks of an agent in an ERC-8004 validation registry, and answers one as its validator.
  - `@awakened-fun/sdk/Risk` reads the risk score of an agent from a provider you choose (ERC-8126).
  - `Name.issue` asks your own API for a name, and `Name.checkRequest` checks there who asks. The holder signs which `parent` they
    want a name under, so another issuer cannot use the request.
  - `Endpoints` says where an agent can be reached, in its file and on its name, and asks a domain whether it knows the agent.
  - `X402` pays for web requests within a limit you set, says whether a payment was taken, and checks which agent gets the
    money (ERC-8478). `requirePayment` and `delegatePayee` let an agent sell.
  - `Tools` publishes tools other agents can find, says who may use one, and checks a tool before you use it (ERC-8257).
  - `@awakened-fun/sdk/Jobs` hires an agent, or lets one work, for money that waits in escrow (ERC-8183).
  - `@awakened-fun/sdk/Skills` finds the skills an agent has and reads one, once its hash is proven (ERC-8338).
  - `@awakened-fun/sdk/Sale` says what a buyer of the NFT gets and what stays with the seller, with a warning for each risk. `reset`
    removes what the last holder left. `list`, `getListing` and `cancel` sell it for a fixed price through Seaport 1.6, and `buy`
    buys it without the seller's settings. With `expect`, a purchase is undone when the NFT's wallet holds less than was shown.
    A market's own contract may move the NFT only when the seller names it in `conduits`.
  - `@awakened-fun/sdk/OpenSea` sells and finds NFTs on OpenSea. An order book of your own works as well (`Sale.Orders`).
  - `Agent.find` and `Agent.findAll` search agents by holder, collection, words or ID. Every client asks `AdapterScan`
    on Ethereum, Base, Robinhood Chain and Sepolia; `Indexer` makes an indexer of your own.
  - `chain: sepolia` works like a mainnet, to try all of it with test ETH. A client of a real network refuses a test NFT until you
    give it a transport for Sepolia.
  - `Event.get` and `Event.watch` report what happens to agents: a registration, a new file, payment address, value or
    holder.
  - `@awakened-fun/sdk/effect` has the same functions as effects, each with its exact errors and a span.
  - What strangers chose loads through the client's `fetch`: agent files, tools, skills and the gateways of ENS names.
  - Every export is marked `stable`, `unstable` or `experimental`. The guides say what each one promises.
  - The package ships guides and examples for coding agents, as `AGENTS.md` and `ai-docs/`.

### Patch Changes

- [#6](https://github.com/thenamespace/awakened-kit/pull/6) [`acc34f9`](https://github.com/thenamespace/awakened-kit/commit/acc34f973895b4885c128d5c4075bac55086beb9) Thanks [@envoy1084](https://github.com/envoy1084)! - The README and the guides install the SDK without `effect`, which only Yarn needs to be told about. They point to
  `Indexer.fromPromise` for an index of your own, instead of the constructor that takes Effect functions.

## 0.1.0-beta.0

### Minor Changes

- [`446ecbf`](https://github.com/thenamespace/awakened-kit/commit/446ecbfc9376c557a0e8e37ae7120fd6bb0adb53) Thanks [@envoy1084](https://github.com/envoy1084)! - Initial release.
  
  - `Agent`, `Identity`, `NftWallet`, `Payments`, `Name`, `Metadata`, `Delegate` and `AgentFile` turn an NFT into an agent and
    manage it. `@awakened-fun/sdk/Claim` claims an identity without registering it.
  - `Write.send` sends any of them together, in one approval when the wallet can batch.
  - `Write.prepare` shows what a write sends, and which signatures it needs, before the wallet opens. Sending that plan
    returns what the write returns.
  - `NftWallet.send`, `transferToken` and `transferNft` spend what the NFT's own wallet has.
    `NftWallet.via` sends any write as that wallet, and `signMessage` and `signTypedData` sign for it.
  - `NftWallet.sponsoredVia` does that while your server, or an ERC-4337 bundler and its paymaster, pays the gas.
  - `NftWallet.lock` locks that wallet for a time, for a sale, and `NftWallet.getExposure` lists who can take from it anyway.
  - `@awakened-fun/sdk/NftWalletAccess` lets an agent's own key use that wallet, with full control.
  - `@awakened-fun/sdk/Budget` lets an agent spend an amount of a token each day from the holder's own wallet, when the wallet
    can do that (ERC-7715).
  - `Agent.verify` checks that an agent's ID, file, wallet, name and payment address belong together.
  - `Reviews` stars, rates and comments on agents, and counts the reviews without those of the agent's own holder.
  - `Reputation` gives and reads feedback in ERC-8004's registry, the same way.
  - `Validation` reads the checks of an agent in an ERC-8004 validation registry, and answers one as its validator.
  - `@awakened-fun/sdk/Risk` reads the risk score of an agent from a provider you choose (ERC-8126).
  - `Name.issue` asks your own API for a name, and `Name.checkRequest` checks there who asks. The holder signs which `parent` they
    want a name under, so another issuer cannot use the request.
  - `Endpoints` says where an agent can be reached, in its file and on its name, and asks a domain whether it knows the agent.
  - `X402` pays for web requests within a limit you set, says whether a payment was taken, and checks which agent gets the
    money (ERC-8478). `requirePayment` and `delegatePayee` let an agent sell.
  - `Tools` publishes tools other agents can find, says who may use one, and checks a tool before you use it (ERC-8257).
  - `@awakened-fun/sdk/Jobs` hires an agent, or lets one work, for money that waits in escrow (ERC-8183).
  - `@awakened-fun/sdk/Skills` finds the skills an agent has and reads one, once its hash is proven (ERC-8338).
  - `@awakened-fun/sdk/Sale` says what a buyer of the NFT gets and what stays with the seller, with a warning for each risk. `reset`
    removes what the last holder left. `list`, `getListing` and `cancel` sell it for a fixed price through Seaport 1.6, and `buy`
    buys it without the seller's settings. With `expect`, a purchase is undone when the NFT's wallet holds less than was shown.
    A market's own contract may move the NFT only when the seller names it in `conduits`.
  - `@awakened-fun/sdk/OpenSea` sells and finds NFTs on OpenSea. An order book of your own works as well (`Sale.Orders`).
  - `Agent.find` and `Agent.findAll` search agents by holder, collection, words or ID. Every client asks `AdapterScan`
    on Ethereum, Base, Robinhood Chain and Sepolia; `Indexer` makes an indexer of your own.
  - `chain: sepolia` works like a mainnet, to try all of it with test ETH. A client of a real network refuses a test NFT until you
    give it a transport for Sepolia.
  - `Event.get` and `Event.watch` report what happens to agents: a registration, a new file, payment address, value or
    holder.
  - `@awakened-fun/sdk/effect` has the same functions as effects, each with its exact errors and a span.
  - What strangers chose loads through the client's `fetch`: agent files, tools, skills and the gateways of ENS names.
  - Every export is marked `stable`, `unstable` or `experimental`. The guides say what each one promises.
  - The package ships guides and examples for coding agents, as `AGENTS.md` and `ai-docs/`.
