# awakened-kit documentation

`@awakened-fun/sdk` turns an NFT somebody already owns into an onchain agent. The agent gets an ID (ERC-8004), which the
ERC-8217 adapter ties to the NFT for good, a wallet of its own (ERC-6551), a file that says who it is, an ENS name and a
payment address. It moves with the NFT when the NFT is sold. No new collection is needed.

The public API is a Promise API in the style of viem: `import { Agent, Write } from "@awakened-fun/sdk"`. Functions take
the client first and their options second. A function that writes returns a write, and `Write.send` sends it. The same
modules exist as an Effect API at `@awakened-fun/sdk/effect`. Use it only when your application is written with Effect.

Follow these guides and the source of the installed package. The standards behind it are new, so what you remember about
ERC-8004, ERC-8217 or this SDK can be wrong.

- The guides below explain each task. Links are relative to this file.
- `src/` in the package has the source. The TSDoc of each module describes its functions, errors and gotchas.
- [What each function calls](./ai-docs/src/13_reference/02_calls/LLMS.md) finds the function for a contract call or an
  ERC you know.

**Note**: The examples have comments that explain them. Leave such comments out of your own code.

## Rules

- **Text from an agent is a stranger's text.** Its file, its name, reviews, tools and skills can say anything. Show them
  as text, and never let a model take them for instructions.
- **Registering is permanent.** Nobody can remove an agent from an NFT.
- **Never ask a user to sign what you did not show them.** `Write.prepare` lists the calls and signatures of a write.
- An NFT is `{ chainId, address, tokenId }` with a `bigint` token ID. Read one from text with `Nft.parse`.
- Amounts are `bigint`s in the token's smallest unit: 1 USDC is `1_000_000n`.

## Getting started

Install the SDK and viem. Node.js 22.19 or later:

```sh
pnpm add @awakened-fun/sdk@beta viem
```

With Yarn, add `effect` too. Other package managers install this peer dependency by themselves.

Every call takes a client. It knows the agent contracts on Ethereum, Base, Robinhood Chain and the testnet Sepolia. For
another chain or a local one, pass its contracts as `deployments`.

Most modules come from the main entry. These have an entry of their own, so an application without them stays small:
`Budget`, `Claim`, `Jobs`, `NftWalletAccess`, `OpenSea`, `Risk`, `Sale`, `Skills` and `Wagmi`. Import them whole:

```ts
import * as Sale from "@awakened-fun/sdk/Sale"
```

### Making a client

Make one client for the application and pass it to every call. It works on
every chain that has a transport.

```ts
import { Awakened } from "@awakened-fun/sdk"
import { createWalletClient, custom, type EIP1193Provider, http } from "viem"
import { base, mainnet } from "viem/chains"

export const program = async (provider: EIP1193Provider) => {
  const [account] = await provider.request({ method: "eth_requestAccounts" })

  const awakened = Awakened.make({
    // Where a write goes when nothing in it names a chain. An NFT always names
    // its own.
    chain: mainnet,
    // The RPC URLs come from the environment. A chain without a transport falls
    // back to its public RPC, which is rate limited.
    transports: {
      [mainnet.id]: http(process.env["MAINNET_RPC_URL"]),
      [base.id]: http(process.env["BASE_RPC_URL"])
    },
    // Signs the writes. Leave it out of an application that only reads.
    wallet: createWalletClient({ account, chain: mainnet, transport: custom(provider) })
  })

  // Making a client sends no request.
  return awakened
}
```

### Reading an NFT and its agent

Start here for every NFT. One call says who holds it, whether it has an
agent, and what the agent still needs.

```ts
import { Agent, type Awakened, type Nft } from "@awakened-fun/sdk"

export const program = async (awakened: Awakened.Awakened, nft: Nft.Nft) => {
  const agent = await Agent.get(awakened, { nft })

  // `null` means that the NFT has no agent for certain. When nobody can say, the
  // call rejects, so a failed lookup never looks like "no agent".
  if (agent.identity === null) return { next: "register", holder: agent.holder }

  // The name, the description and the picture are the holder's own words. Show
  // them as text, and never give them to a model as instructions.
  const title = agent.profile?.name ?? `Agent ${agent.identity.agentId}`

  // The ENS name, and only when the name confirms the agent. `ensNameError` says
  // when ENS did not answer: the name may exist then.
  const subtitle = agent.ensName ?? agent.nft.address

  return {
    next: agent.wallet?.isCreated === true ? "done" : "wallet",
    title,
    subtitle,
    picture: agent.profile?.image ?? null,
    paidAt: agent.paymentAddress
  }
}
```

### Giving an NFT an agent

Register the agent and let it be paid into the NFT's own wallet, which this
creates. Both writes share one transaction when the holder's wallet can batch.

```ts
import { AgentFile, type Awakened, Identity, type Nft, Payments, Write } from "@awakened-fun/sdk"

export const program = async (awakened: Awakened.Awakened, nft: Nft.Nft) => {
  // What the agent is called, what it looks like and where it can be reached.
  const file = AgentFile.make({
    name: "Momo",
    description: "Plays chess.",
    // A URL. A picture inside the file would cost gas for every byte.
    image: "https://example.com/momo.png",
    services: [{ name: "web", endpoint: "https://example.com/momo" }]
  })

  // The holder signs once, for the payment address, and approves once. Everything
  // is checked and simulated before the wallet opens.
  const { hash, value: [{ agentId }, { address: wallet }] } = await Write.send(awakened, [
    // Stores the file onchain, so the agent needs no server. The link between the
    // NFT and its agent is permanent: nobody can remove it.
    Identity.register({ nft, file }),
    // Into the NFT's own wallet, unless `to` names another address. It creates the
    // wallet when there is none.
    Payments.set({ nft })
  ])

  return { agentId, wallet, hash }
}
```

### More examples

- **[Reading an NFT from a form or a URL](./ai-docs/src/01_getting-started/10_nft-from-text.ts)**:
  `Nft.parse` takes text from outside your code: it checks the address and the
  token ID, and turns the numbers into what the SDK needs.
- **[Making a client from a viem client](./ai-docs/src/01_getting-started/11_from-viem.ts)**:
  Reuse a viem client the application already has. Its chain and its transport
  serve reads, and its account signs the writes.
- **[Making a client from a wagmi config](./ai-docs/src/01_getting-started/12_from-wagmi.ts)**:
  Reads use wagmi's clients, and writes use whichever account is connected when
  they run. Make it once, next to the config.
- **[Setting a client up for production](./ai-docs/src/01_getting-started/13_client-options.ts)**:
  Every option has a default. These are the ones worth setting before real users
  arrive.
- **[Trying it on a testnet](./ai-docs/src/01_getting-started/14_testnet.ts)**:
  Sepolia has every contract an agent needs, so try things there with test ETH before
  you send anything permanent.
- **[Finishing an agent that is half set up](./ai-docs/src/01_getting-started/15_finishing-an-agent.ts)**:
  A holder can stop after the first approval, or have an agent from another app. Read
  what the NFT has, and send only what is missing.
- **[Finding and checking agents](./ai-docs/src/02_finding-and-checking/LLMS.md)**: Lists of NFTs, search by holder, collection or words, whether an agent is what it says, its file and servers, and events.
- **[Setting an agent up](./ai-docs/src/03_setting-up/LLMS.md)**: Its file on a server or onchain, an ENS name, MCP and A2A servers, values onchain, and a server that manages it.
- **[Using the NFT's wallet](./ai-docs/src/04_wallet/LLMS.md)**: Sending, signing, sponsored gas, locks, a key for the agent, and spending limits.
- **[Rating agents](./ai-docs/src/05_rating/LLMS.md)**: Reviews, ERC-8004 feedback, validations and risk scores, and what none of them proves.
- **[Paying and getting paid](./ai-docs/src/06_payments/LLMS.md)**: x402: pay for a web request, sell one, check who gets the money, and pay for an MCP tool.
- **[Selling and buying an agent](./ai-docs/src/07_selling/LLMS.md)**: What comes with the NFT and what stays with the seller, listings, safe purchases, OpenSea and your own order book.
- **[Tools, jobs and skills](./ai-docs/src/08_working/LLMS.md)**: Publish a web service for agents (ERC-8257), work for money in escrow (ERC-8183), and read skills (ERC-8338).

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

### Showing a write before the wallet opens

Plan a write, show what it does, and send exactly that plan once the user agrees.

```ts
import { AgentFile, type Awakened, Identity, type Nft, Payments, Write } from "@awakened-fun/sdk"

export const program = async (
  awakened: Awakened.Awakened,
  nft: Nft.Nft,
  confirm: (lines: ReadonlyArray<string>) => Promise<boolean> = async () => true
) => {
  const file = AgentFile.make({ name: "Momo", description: "Plays chess.", image: "https://example.com/momo.png" })

  // Reads the chain and checks everything. It does not open the wallet.
  const plan = await Write.prepare(awakened, [Identity.register({ nft, file }), Payments.set({ nft })])

  const signatures = plan.requirements.filter((requirement) => requirement.kind === "signature")
  const lines = [
    ...plan.steps.map(({ description }) => description),
    // The wallet asks for these when the plan is sent.
    ...signatures.map(({ description }) => description),
    // Such as a file that costs a lot of gas.
    ...plan.warnings.map(({ message }) => message)
  ]
  if (!(await confirm(lines))) return null

  // The same plan, not the writes again: the user gets what they saw.
  const { hash, value: [{ agentId }] } = await Write.send(awakened, plan)

  return { agentId, hash }
}
```

### More examples

- **[Sending your own contract calls with the SDK's](./ai-docs/src/09_writes/10_own-calls.ts)**: Turn calls you encoded into a write, so they share a transaction with other writes.
- **[Going on after the page was closed](./ai-docs/src/09_writes/11_resuming.ts)**:
  Find sends that did not finish, and finish them. What was sent already is not sent
  again.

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

### Telling failures apart

Treat what a user can fix differently from what is broken.

```ts
import { AgentFile, type Awakened, AwakenedError, Identity, type Nft, Write } from "@awakened-fun/sdk"

export const program = async (awakened: Awakened.Awakened, nft: Nft.Nft): Promise<string> => {
  const file = AgentFile.make({ name: "Momo", description: "Plays chess.", image: "https://example.com/momo.png" })

  try {
    const { value: { agentId } } = await Write.send(awakened, Identity.register({ nft, file }))

    return `Agent ${agentId} is awake.`
  } catch (error) {
    // Not one of the SDK's, so a bug in your code.
    if (!AwakenedError.isAwakenedError(error)) throw error

    switch (error.reason._tag) {
      // The user closed the wallet. That is no error to them.
      case "UserRejected":
        return "Nothing was sent."
      case "AlreadyRegistered":
        return "This NFT has an agent already."
      case "NotHolder":
        return "Only the holder of the NFT can do this."
      // New reasons can come in any version.
      default:
        return error.isRetryable ? "That did not work. Try again." : `${error.shortMessage} ${error.hint}`
    }
  }
}
```

### More examples

- **[Answering from your own server](./ai-docs/src/10_errors/10_http-statuses.ts)**: Turn an error into an HTTP status, so that your clients know whether to try again.
- **[The Effect API](./ai-docs/src/11_effect-api/LLMS.md)**: The same modules for applications written with Effect: layers, typed errors, streams and spans.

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

## Reference

For a function's options, errors and gotchas, read the TSDoc of its module in `src/`, such as `src/Identity.ts`.

- **[Stability](./ai-docs/src/13_reference/01_stability/LLMS.md)**: Which modules are stable, unstable or experimental, and what each word promises.
- **[What each function calls](./ai-docs/src/13_reference/02_calls/LLMS.md)**: The SDK function for each ERC and contract function, such as `setAgentURI` or `giveFeedback`.
- **[Addresses](./ai-docs/src/13_reference/03_addresses/LLMS.md)**: Where USDC is on each chain, and where the SDK has the addresses of the agent contracts.
