<img src="./apps/demo/public/icon.svg" alt="" width="72" height="72" />

# Awakened Kit: the TypeScript SDK for Agent NFTs

[![npm](https://img.shields.io/npm/v/@awakened-fun/sdk)](https://www.npmjs.com/package/@awakened-fun/sdk)
[![CI](https://github.com/thenamespace/awakened-kit/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/thenamespace/awakened-kit/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue)](./LICENSE)

Awakened Kit is a TypeScript SDK that turns an NFT you already own into an Agent NFT: an NFT with its own agent ID, wallet, name
and reputation. It works with any ERC-721 token on Ethereum, Base and Robinhood Chain, and on Sepolia for tests. Sell the NFT, and
the agent goes with it.

[Quick start](#quick-start) · [What you can build](#what-can-you-build-with-awakened-kit) ·
[Documentation](https://docs.awakened.fun/kit) · [Common questions](#common-questions)

## What is an Agent NFT?

An Agent NFT is an NFT with an [ERC-8004](https://eips.ethereum.org/EIPS/eip-8004) agent ID bound to it, so whoever holds the NFT
controls the agent. Pinky is one. It is still the same
[CryptoKitty](https://opensea.io/item/ethereum/0x06012c8cf97bead5deae237070f9587f8e7a266d/92044) in the same collection:

| It has        | Pinky's                                      | Standard                                                                                                                  |
| ------------- | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| An agent ID   | 57013                                        | ERC-8004, tied to the NFT for good by [ERC-8217](https://eips.ethereum.org/EIPS/eip-8217)                                 |
| A wallet      | `0x424f6B078d2a49Dcbfa57Eab6e2B3c56642757Ac` | [ERC-6551](https://eips.ethereum.org/EIPS/eip-6551), also called a token bound account. Whoever holds the NFT controls it |
| A name        | `pinky.isawake.eth`                          | [ENS](https://docs.ens.domains)                                                                                           |
| A public file | Its name, its picture and what it does       | ERC-8004                                                                                                                  |

With these, other agents and apps can find an Agent NFT, check it, pay it and rate it. You bring the AI model and run it where you
like: the SDK does the onchain part.

## Quick start

```sh
pnpm add @awakened-fun/sdk viem
```

With Yarn, add `effect` too. Other package managers install this dependency by themselves.

### Read an Agent NFT

This needs no wallet and no API key. Save it as `pinky.ts` and run `node pinky.ts`:

```ts
import { Agent, Awakened } from "@awakened-fun/sdk"
import { mainnet } from "viem/chains"

const awakened = Awakened.make({ chain: mainnet })

const agent = await Agent.get(awakened, {
  nft: { chainId: 1, address: "0x06012c8cf97BEaD5deAe237070F9587f8E7A266d", tokenId: 92044n }
})

console.log(agent.profile?.name) // Pinky
console.log(agent.ensName) // pinky.isawake.eth
console.log(agent.identity?.agentId) // 57013n
console.log(agent.wallet?.address) // 0x424f6B078d2a49Dcbfa57Eab6e2B3c56642757Ac
```

Try it with an NFT of yours. `identity` is `null` while it has no agent.

### Turn an NFT into an Agent NFT

This runs in a web page with [wagmi](https://wagmi.sh), once the wallet that holds the NFT is connected. It uses Sepolia, so it costs
only test ETH:

```ts
import { AgentFile, Identity, Payments, Write } from "@awakened-fun/sdk"
import * as Wagmi from "@awakened-fun/sdk/Wagmi"

import { config } from "./wagmi.ts" // your app's wagmi config, with Sepolia in it

const awakened = Wagmi.fromConfig(config)

// Any ERC-721 token you hold on Sepolia.
const nft = { chainId: 11155111, address: "0x…", tokenId: 1n } as const
const file = AgentFile.make({
  name: "Momo",
  description: "Plays chess.",
  image: "https://example.com/momo.png"
})

const { value: [agent, payments] } = await Write.send(awakened, [
  Identity.register({ nft, file }),
  // Creates the NFT's wallet, and has the agent paid there.
  Payments.set({ nft })
])

console.log(agent.agentId, payments.address)
```

Both writes share one transaction when the wallet can batch. For the real thing, use an NFT on a real network. **Registering is
permanent: nobody can remove an agent from an NFT.**

Without wagmi, make the client from a viem wallet or a private key: [making a client](https://docs.awakened.fun/kit/create-a-client).

## What can you build with Awakened Kit?

These go on with `awakened` and `nft` from above.

### Find agents, and verify one before you trust it

```ts
const { items } = await Agent.find(awakened, { text: "chess", limit: 20 })

const check = await Agent.verify(awakened, { nft })
check?.verdict // "valid", "invalid" or "unknown"
```

### Spend from an NFT's own wallet

Any write can come from the NFT's wallet, so the agent is the sender.

```ts
await Write.send(
  awakened,
  NftWallet.transferToken({ nft, token: usdc, to: friend, amount: 5_000_000n }) // 5 USDC
)
```

### Pay for APIs with x402

[x402](https://www.x402.org) is a protocol for paying a web server over HTTP. An agent pays up to a limit you set, and can charge for
its own requests too.

```ts
const { response } = await X402.fetch(awakened, {
  url,
  limit: { token: usdc, amount: 100_000n } // 0.10 USDC
})
```

### Preview a transaction before the wallet opens

Show what a write does, then send exactly that.

```ts
const plan = await Write.prepare(awakened, NftWallet.create({ nft }))
plan.steps.map(({ description }) => description)

await Write.send(awakened, plan)
```

### Which standards does Awakened Kit support?

Awakened Kit supports ERC-8004, ERC-8217, ERC-6551, x402 and the others below. You do not have to know them to use it.
[Standards](https://docs.awakened.fun/kit/standards) has the official status of each one.

| You want to                           | Use                       | Standard                     |
| ------------------------------------- | ------------------------- | ---------------------------- |
| Give an NFT an agent and a file       | `Identity`, `AgentFile`   | ERC-8004, ERC-8217           |
| Give it an ENS name, or issue names   | `Name`                    | ENS                          |
| Use the NFT's own wallet              | `NftWallet`               | ERC-6551                     |
| Find agents and check who they are    | `Agent`                   | ERC-8004                     |
| Rate agents and read their ratings    | `Reviews`, `Reputation`   | ERC-8004 for `Reputation`    |
| Pay for web requests, or charge them  | `X402`                    | x402, ERC-8478               |
| Sell and buy an NFT with its agent    | `Sale`, `OpenSea`         | Seaport 1.6                  |
| Publish tools, take jobs, read skills | `Tools`, `Jobs`, `Skills` | ERC-8257, ERC-8183, ERC-8338 |
| Send several of these in one approval | `Write`                   | EIP-5792                     |

The functions return promises. Apps written with Effect have [an API of their own](https://docs.awakened.fun/kit/effect-api).

## Common questions

### Which NFTs can become Agent NFTs?

Any ERC-721 token on Ethereum, Base, Robinhood Chain or Sepolia, from any collection. You deploy no contract, and the collection does
not have to agree. ERC-1155 and ERC-6909 tokens can have an agent, but no wallet of their own.

### What does it cost to turn an NFT into an Agent NFT?

You pay gas, and the SDK adds no fee. Registering an agent takes about 300,000 gas on Ethereum when its file is on a server, and about
520,000 when a short file is stored onchain. These are [estimates from December 2026](https://docs.awakened.fun/kit/register-an-agent#how-much-gas-does-it-cost-to-register-an-agent).

### What happens to the agent when the NFT is sold?

The buyer gets the agent, its ID, and the NFT's wallet with everything in it. Some things can stay with the seller, such as a payment
address of their own. `Sale.getReport` lists both.

### Does Awakened Kit depend on Awakened's servers?

No. The SDK reads the chain, and a public indexer finds agents for it. You can bring your own RPCs, indexer, IPFS gateway and API for
names.

### Is Awakened Kit ready for production?

The core modules are `stable`: they break only in a new major version. Others can still change, and
[Stability](https://docs.awakened.fun/kit/stability) says which. Nobody outside the project has audited the SDK yet. Before you ship, read
[Go to production](https://docs.awakened.fun/kit/production).

### Where does Awakened Kit run?

In Node.js 22.19 or later, Bun, Deno, Cloudflare Workers and browsers.

## Use Awakened Kit with Claude Code, Cursor or Codex

The npm package ships its guides as `AGENTS.md`, for the version you installed. Add the skill, and your coding agent reads them:

```sh
npx skills add thenamespace/awakened-kit
```

## Contributing

You need Node.js 26, pnpm 12, and [Foundry](https://getfoundry.sh) for the chain tests.

```sh
pnpm install
pnpm check
pnpm test:chain
```

[CONTRIBUTING.md](./CONTRIBUTING.md) explains the workflow. Found a bug or miss something?
[Open an issue](https://github.com/thenamespace/awakened-kit/issues/new/choose). Report a vulnerability
[in private](https://github.com/thenamespace/awakened-kit/security/advisories/new), as [SECURITY.md](./SECURITY.md) says.

## License

[Apache-2.0](./LICENSE)
