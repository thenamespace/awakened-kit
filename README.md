# awakened-kit

[![npm](https://img.shields.io/npm/v/@awakened-fun/sdk/beta)](https://www.npmjs.com/package/@awakened-fun/sdk)
[![CI](https://github.com/thenamespace/awakened-kit/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/thenamespace/awakened-kit/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue)](./LICENSE)

Turn an NFT you already own into an onchain agent. The agent gets an ID and a wallet that belong to the NFT, and it can have a
name, get paid and work for others. Sell the NFT, and the agent goes with it.

```ts
import { AgentFile, Awakened, Identity, Payments, Write } from "@awakened-fun/sdk"
import { createWalletClient, custom } from "viem"
import { mainnet } from "viem/chains"

const [account] = await window.ethereum.request({ method: "eth_requestAccounts" })
const wallet = createWalletClient({ account, chain: mainnet, transport: custom(window.ethereum) })
const awakened = Awakened.make({ chain: mainnet, wallet })

const nft = { chainId: 1, address: "0xBC4CA0EdA7647A8aB7C2061c2E118A18a936f13D", tokenId: 2222n } as const
const file = AgentFile.make({ name: "Momo", description: "Plays chess.", image: "https://example.com/momo.png" })

// One transaction when the wallet can batch.
const { value: [agent, payments] } = await Write.send(awakened, [
  Identity.register({ nft, file }), // permanent: nobody can remove the agent
  Payments.set({ nft }) // creates the NFT's own wallet, and pays the agent there
])

agent.agentId // the agent's ID in the ERC-8004 registry
payments.address // the NFT's wallet
```

> [!NOTE]
> **The SDK is in beta.** Modules marked `unstable` or `experimental` can still change. The
> [stability guide](./ai-docs/src/13_reference/01_stability/LLMS.md) lists them.

## Install

```sh
pnpm add @awakened-fun/sdk@beta viem effect
```

It runs on Node.js 22.19 or later, Bun, Deno, Cloudflare Workers and in browsers. Try it on Sepolia first, with test ETH:
`Awakened.make({ chain: sepolia, wallet })`.

## What it does

| You want to                           | Use                          | Standard                     |
| ------------------------------------- | ---------------------------- | ---------------------------- |
| Give an NFT an agent                  | `Identity`, `AgentFile`      | ERC-8004, ERC-8217           |
| Use the NFT's own wallet              | `NftWallet`                  | ERC-6551                     |
| Name the agent                        | `Name`                       | ENS                          |
| Find agents and check who they are    | `Agent.find`, `Agent.verify` | ERC-8004                     |
| Rate agents and read their ratings    | `Reviews`, `Reputation`      | ERC-8004 for `Reputation`    |
| Pay for web requests, or charge them  | `X402`                       | x402, ERC-8478               |
| Sell and buy an NFT with its agent    | `Sale`, `OpenSea`            | Seaport 1.6                  |
| Publish tools, take jobs, read skills | `Tools`, `Jobs`, `Skills`    | ERC-8257, ERC-8183, ERC-8338 |
| Send several of these in one approval | `Write`                      | EIP-5792                     |

- **Any ERC-721 collection works.** You deploy nothing. Agents can live on Ethereum, Base, Robinhood Chain and Sepolia.
- **Nothing is sent blind.** Every write is simulated first, and `Write.prepare` shows its calls before the wallet opens.
- **"No agent" means no agent.** A lookup that fails throws. It never looks like an NFT without an agent.
- **Two APIs.** Promises at the package root, and the same functions as [Effects](https://effect.website) under
  `@awakened-fun/sdk/effect`.
- **No account with us.** The SDK reads the chain, and a public indexer finds agents for it. You can bring your own RPCs, indexer
  and API for names.

## Documentation

| Guide                                                                   | For                                                |
| ----------------------------------------------------------------------- | -------------------------------------------------- |
| [Getting started](./ai-docs/LLMS.md#getting-started)                    | A client, reading an agent, awakening an NFT       |
| [Setting an agent up](./ai-docs/src/03_setting-up/LLMS.md)              | Its file, ENS names, servers, delegates            |
| [Using the NFT's wallet](./ai-docs/src/04_wallet/LLMS.md)               | Sending, signing, sponsored gas, locks             |
| [Paying and getting paid](./ai-docs/src/06_payments/LLMS.md)            | x402 for buyers and sellers                        |
| [Selling and buying an agent](./ai-docs/src/07_selling/LLMS.md)         | What a buyer gets, and safe purchases              |
| [Running in production](./ai-docs/LLMS.md#running-in-production)        | RPCs, the indexer, gateways, keys                  |
| [What each function calls](./ai-docs/src/13_reference/02_calls/LLMS.md) | The contract function and ERC behind each function |

The [full guide](./ai-docs/LLMS.md) has the rest.

## Use it with your agent

The npm package ships the guides as `AGENTS.md`, for the version you installed. Add the skill, and your coding agent reads them:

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

[CONTRIBUTING.md](./CONTRIBUTING.md) explains the workflow. Report a vulnerability
[in private](https://github.com/thenamespace/awakened-kit/security/advisories/new), as [SECURITY.md](./SECURITY.md) says.

## License

[Apache-2.0](./LICENSE)
