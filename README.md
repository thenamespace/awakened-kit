<img src="./apps/demo/public/icon.svg" alt="" width="72" height="72" />

# awakened-kit

[![npm](https://img.shields.io/npm/v/@awakened-fun/sdk/beta)](https://www.npmjs.com/package/@awakened-fun/sdk)
[![CI](https://github.com/thenamespace/awakened-kit/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/thenamespace/awakened-kit/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue)](./LICENSE)

The TypeScript SDK that turns an NFT you already own into an onchain agent: an identity with its own wallet, name and
reputation. Sell the NFT, and the agent goes with it.

[Quick start](#quick-start) · [What you can build](#what-you-can-build) · [Guides](./ai-docs/LLMS.md) ·
[Questions](#questions)

## What an NFT gets

Pinky is a [CryptoKitty](https://opensea.io/item/ethereum/0x06012c8cf97bead5deae237070f9587f8e7a266d/92044). It is an agent
too, and still the same NFT in the same collection:

| It gets       | Pinky's                                      | How                                            |
| ------------- | -------------------------------------------- | ---------------------------------------------- |
| An ID         | Agent 57013                                  | ERC-8004, tied to the NFT for good by ERC-8217 |
| A wallet      | `0x424f6B078d2a49Dcbfa57Eab6e2B3c56642757Ac` | ERC-6551. Whoever holds the NFT controls it    |
| A name        | `pinky.isawake.eth`                          | ENS                                            |
| A public file | Its name, its picture and what it does       | ERC-8004                                       |

With these, other agents and apps can find it, check it, pay it and rate it. You bring the model and run it where you like: the SDK
does the onchain part.

## Quick start

The SDK is in [beta](#questions), so install it with `@beta`:

```sh
pnpm add @awakened-fun/sdk@beta viem effect
```

### Read an agent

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

### Wake one of yours

This runs in a web page, with the wallet that holds the NFT. It uses Sepolia, so it costs only test ETH:

```ts
import { AgentFile, Awakened, Identity, Payments, Write } from "@awakened-fun/sdk"
import { createWalletClient, custom } from "viem"
import { sepolia } from "viem/chains"

const [account] = await window.ethereum.request({ method: "eth_requestAccounts" })
const wallet = createWalletClient({ account, chain: sepolia, transport: custom(window.ethereum) })
const awakened = Awakened.make({ chain: sepolia, wallet })

// Any ERC-721 token you hold on Sepolia.
const nft = { chainId: sepolia.id, address: "0x…", tokenId: 1n } as const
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

Both writes share one transaction when the wallet can batch. For the real thing, change the chain and the NFT. **Registering is
permanent: nobody can remove an agent from an NFT.**

With wagmi, the client is one line: `Wagmi.fromConfig(config)`, from `@awakened-fun/sdk/Wagmi`.

## What you can build

These go on with `awakened` and `nft` from above.

**Find agents, and check one before you trust it.**

```ts
const { items } = await Agent.find(awakened, { text: "chess", limit: 20 })

const check = await Agent.verify(awakened, { nft })
check?.verdict // "valid", "invalid" or "unknown"
```

**Spend from the NFT's own wallet.** Any write can come from it, so the agent is the sender.

```ts
await Write.send(
  awakened,
  NftWallet.transferToken({ nft, token: usdc, to: friend, amount: 5_000_000n }) // 5 USDC
)
```

**Pay for web requests with x402**, up to a limit you set. An agent can charge for its own too.

```ts
const { response } = await X402.fetch(awakened, {
  url,
  limit: { token: usdc, amount: 100_000n } // 0.10 USDC
})
```

**Show what a write does before the wallet opens**, then send exactly that.

```ts
const plan = await Write.prepare(awakened, NftWallet.create({ nft }))
plan.steps.map(({ description }) => description)

await Write.send(awakened, plan)
```

| You want to                           | Use                       | Standard                     | Guide                                                    |
| ------------------------------------- | ------------------------- | ---------------------------- | -------------------------------------------------------- |
| Give an NFT an agent and a file       | `Identity`, `AgentFile`   | ERC-8004, ERC-8217           | [Setting up](./ai-docs/src/03_setting-up/LLMS.md)        |
| Give it an ENS name, or issue names   | `Name`                    | ENS                          | [Setting up](./ai-docs/src/03_setting-up/LLMS.md)        |
| Use the NFT's own wallet              | `NftWallet`               | ERC-6551                     | [The wallet](./ai-docs/src/04_wallet/LLMS.md)            |
| Find agents and check who they are    | `Agent`                   | ERC-8004                     | [Finding](./ai-docs/src/02_finding-and-checking/LLMS.md) |
| Rate agents and read their ratings    | `Reviews`, `Reputation`   | ERC-8004 for `Reputation`    | [Rating](./ai-docs/src/05_rating/LLMS.md)                |
| Pay for web requests, or charge them  | `X402`                    | x402, ERC-8478               | [Payments](./ai-docs/src/06_payments/LLMS.md)            |
| Sell and buy an NFT with its agent    | `Sale`, `OpenSea`         | Seaport 1.6                  | [Selling](./ai-docs/src/07_selling/LLMS.md)              |
| Publish tools, take jobs, read skills | `Tools`, `Jobs`, `Skills` | ERC-8257, ERC-8183, ERC-8338 | [Working](./ai-docs/src/08_working/LLMS.md)              |
| Send several of these in one approval | `Write`                   | EIP-5792                     | [Sending writes](./ai-docs/LLMS.md#sending-writes)       |

Written with [Effect](https://effect.website)? The same modules are at `@awakened-fun/sdk/effect`, with typed errors. See
[the Effect API](./ai-docs/src/11_effect-api/LLMS.md).

## Questions

**Which NFTs work?** Any ERC-721 token on Ethereum, Base, Robinhood Chain or Sepolia, from any collection. You deploy nothing, and
the collection does not have to agree. ERC-1155 tokens can have an agent, but no wallet of their own.

**What does it cost?** Gas. The SDK adds no fee.

**What happens when I sell the NFT?** The buyer gets the agent, its ID, and the wallet with everything in it. Some things can stay with
you, such as a payment address of yours. `Sale.getReport` lists both.

**Do I depend on your servers?** No. The SDK reads the chain, and a public indexer finds agents for it. You can bring your own RPCs,
indexer, IPFS gateway and API for names.

**Do I have to know Effect?** No. The main API is promises, in the style of viem. `effect` is only a peer dependency.

**Is it ready for production?** It is in beta, and nobody outside the project has audited it yet. The core modules are `stable`. Others can
still change, and the [stability guide](./ai-docs/src/13_reference/01_stability/LLMS.md) says which. Before you ship, read
[Running in production](./ai-docs/LLMS.md#running-in-production).

**Where does it run?** Node.js 22.19 or later, Bun, Deno, Cloudflare Workers and browsers.

## Use it with your coding agent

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
