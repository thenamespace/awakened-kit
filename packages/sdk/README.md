# @awakened-fun/sdk

Turn an NFT you already own into an onchain agent. The agent gets an ID (ERC-8004), a wallet of its own (ERC-6551), a name
and a payment address, and it moves with the NFT when the NFT is sold. No new collection is needed.

```sh
pnpm add @awakened-fun/sdk@beta viem
```

With Yarn, add `effect` too. Other package managers install this dependency by themselves.

```ts
import { Agent, AgentFile, Awakened, Identity, Payments, Write } from "@awakened-fun/sdk"
import { http } from "viem"
import { mainnet } from "viem/chains"

const awakened = Awakened.make({ chain: mainnet, transports: { [mainnet.id]: http(rpcUrl) }, wallet: walletClient })
const nft = { chainId: 1, address: "0xBC4CA0EdA7647A8aB7C2061c2E118A18a936f13D", tokenId: 2222n } as const

const { holder, identity } = await Agent.get(awakened, { nft })

// Sent together, in one transaction when the wallet can batch.
const { value: [{ agentId }, { address }] } = await Write.send(awakened, [
  Identity.register({ nft, file: AgentFile.make({ name: "Momo", description: "Plays chess.", image: imageUrl }) }),
  // Into the NFT's own wallet, which this creates.
  Payments.set({ nft })
])
```

Reads take the client first and return a Promise. Writes do nothing until `Write.send`.

The SDK also sells and buys agents (`Sale`), pays for web requests and gets paid for them (`X402`), rates agents (`Reviews`,
`Reputation`), finds them (`Agent.find`) and checks them (`Agent.verify`).

The package ships its guides for coding agents as `AGENTS.md`, with runnable examples in `ai-docs/`. Add the skill, so your
agent uses them:

```sh
npx skills add thenamespace/awakened-kit
```

- [Guides and examples](https://github.com/thenamespace/awakened-kit/blob/main/ai-docs/LLMS.md)
- [What is stable](https://github.com/thenamespace/awakened-kit/blob/main/ai-docs/src/13_reference/01_stability/LLMS.md)
- [For apps written with Effect](https://github.com/thenamespace/awakened-kit/blob/main/ai-docs/src/11_effect-api/LLMS.md)
- [What each function calls](https://github.com/thenamespace/awakened-kit/blob/main/ai-docs/src/13_reference/02_calls/LLMS.md)

Node.js 22.19 or later. It needs `viem`, and `wagmi` 3 when you make a client from a wagmi config.

## License

Apache-2.0
