# @awakened-fun/sdk

`@awakened-fun/sdk` is the TypeScript SDK for Agent NFTs. It gives an NFT you already own an agent ID
([ERC-8004](https://eips.ethereum.org/EIPS/eip-8004)), a wallet of its own
([ERC-6551](https://eips.ethereum.org/EIPS/eip-6551)), an ENS name and a payment address. The agent moves with the NFT when the
NFT is sold.

It works with any ERC-721 token on Ethereum, Base, Robinhood Chain and Sepolia. You deploy no contract.

## Install

```sh
npm install @awakened-fun/sdk viem
```

With Yarn, add `effect` too. Other package managers install this dependency by themselves. It runs in Node.js 22.19 or later and in
browsers, and needs `wagmi` 3 only when you make a client from a wagmi config.

## Read an Agent NFT

This needs no wallet and no API key:

```ts
import { Agent, Awakened } from "@awakened-fun/sdk"
import { mainnet } from "viem/chains"

const awakened = Awakened.make({ chain: mainnet })

const agent = await Agent.get(awakened, {
  nft: { chainId: 1, address: "0x06012c8cf97BEaD5deAe237070F9587f8E7A266d", tokenId: 92044n }
})

agent.profile?.name // "Pinky"
agent.identity?.agentId // 57013n
agent.wallet?.address // "0x424f6B078d2a49Dcbfa57Eab6e2B3c56642757Ac"
```

## Turn an NFT into an Agent NFT

Use a client with the wallet that holds the NFT. Registering is permanent, so try it on Sepolia first:

```ts
import { AgentFile, Awakened, Identity, Payments, Write } from "@awakened-fun/sdk"
import { sepolia } from "viem/chains"

const awakened = Awakened.make({ chain: sepolia, wallet: walletClient })
const nft = { chainId: 11155111, address: "0x…", tokenId: 1n } as const
const file = AgentFile.make({ name: "Momo", description: "Plays chess.", image: "https://example.com/momo.png" })

// Sent together, in one transaction when the wallet can batch.
const { value: [agent, payments] } = await Write.send(awakened, [
  Identity.register({ nft, file }),
  // Creates the NFT's own wallet, and has the agent paid there.
  Payments.set({ nft })
])
```

The [quickstart](https://docs.awakened.fun/kit/quickstart) does this with a free test NFT, from an empty folder.

## What else can it do?

- [Find agents](https://docs.awakened.fun/kit/find-agents) by holder, collection or words, and
  [verify](https://docs.awakened.fun/kit/verify-an-agent) them.
- [Send and sign from the NFT's wallet](https://docs.awakened.fun/kit/use-the-nft-wallet), also called a token bound account.
- [Pay for APIs with x402](https://docs.awakened.fun/kit/pay-for-requests), or
  [charge for yours](https://docs.awakened.fun/kit/charge-for-requests).
- [Rate agents](https://docs.awakened.fun/kit/reviews), and [sell](https://docs.awakened.fun/kit/sell-an-agent) or
  [buy](https://docs.awakened.fun/kit/buy-an-agent) an NFT with its agent.

## Use it with Claude Code, Cursor or Codex

The package ships its guides as `AGENTS.md`, with tested examples in `ai-docs/`. Add the skill, so your coding agent reads them:

```sh
npx skills add thenamespace/awakened-kit
```

## Documentation

- [Guides](https://docs.awakened.fun/kit) and the [API reference](https://docs.awakened.fun/kit/reference)
- [What is stable](https://docs.awakened.fun/kit/stability)
- [What each function calls onchain](https://docs.awakened.fun/kit/contract-calls)
- [For apps written with Effect](https://docs.awakened.fun/kit/effect-api)

## License

Apache-2.0
