# @awakened-fun/sdk

Turn an NFT you already own into an onchain agent.

The SDK is in development and not on npm yet.

```ts
import { Identity, NftWallet, Payments, Write } from "@awakened-fun/sdk"

const nft = { chainId: 1, address: "0xBC4CA0EdA7647A8aB7C2061c2E118A18a936f13D", tokenId: 2222n } as const

const { value: [{ agentId }, wallet] } = await Write.send(awakened, [
  Identity.register({ nft, fileUrl: "https://example.com/agents/2222.json" }),
  NftWallet.create({ nft }),
  Payments.set({ nft })
])
```

The NFT now has an agent ID (ERC-8004, bound to the NFT by ERC-8217), a wallet of its own (ERC-6551), and gets paid into
it. With a wallet that batches, the holder signs once and approves once.

## Install

```sh
pnpm add @awakened-fun/sdk effect viem
```

`effect` and `viem` are peer dependencies. Add `wagmi` 3 to make a client from a wagmi config. Node.js 22.19 or later.

## Make a client

From viem transports, with a wallet for writes:

```ts
import { AdapterScan, Awakened } from "@awakened-fun/sdk"
import { http } from "viem"
import { base, mainnet } from "viem/chains"

const awakened = Awakened.make({
  chain: mainnet,
  transports: { [mainnet.id]: http(mainnetUrl), [base.id]: http(baseUrl) },
  wallet: walletClient,
  indexer: AdapterScan.make()
})
```

From a viem client you already have:

```ts
const awakened = Awakened.fromViem(walletClient)
```

From a wagmi config. The client follows the connected account:

```ts
import { fromConfig } from "@awakened-fun/sdk/Wagmi"

const awakened = fromConfig(wagmiConfig)
```

One client works on every chain. It knows the agent contracts on Ethereum, Base and Robinhood Chain; pass `deployments`
for another chain or a devnet. A chain without a transport uses its public RPC, which is rate limited, so pass
`transports` in production.

The `indexer` finds the agents an NFT already has. Without one, the SDK reads the adapter's whole event history, which
many public RPCs refuse.

Files on IPFS and Arweave load through free public gateways, `ipfs.filebase.io` and `arweave.net`. They limit how often you may
ask, and such services end: `ipfs.io` stopped answering apps in September 2026. Pass `gateways: { ipfs, arweave }` with your own in
production.

## Awaken an NFT

Start by asking what the NFT has:

```ts
import { Agent } from "@awakened-fun/sdk"

const { identity, name, paymentAddress, wallet } = await Agent.get(awakened, { nft })
```

`identity` is `null` only when the NFT has no agent for certain. If the lookup fails, the call fails. For a list, each
NFT has its `agent` or its `error`:

```ts
const answers = await Agent.getMany(awakened, { nfts })
const asleep = answers.filter(({ agent }) => agent?.identity === null)
```

| Step                   | Function                   | Needs                                          |
| ---------------------- | -------------------------- | ---------------------------------------------- |
| Give it an ID          | `Identity.register`        | The NFT's holder, or a delegate                |
| Create its wallet      | `NftWallet.create`         | Nothing. Anybody can pay for it                |
| Get paid               | `Payments.set`             | An agent. The receiving address signs for free |
| Name it                | `Name.issue` or `Name.set` | An agent                                       |
| Store values onchain   | `Metadata.set`             | An agent                                       |
| Let a server manage it | `Delegate.allow`           | The NFT's holder                               |

- **The link is permanent.** The agent moves with the NFT when it is sold, and nobody can remove it. So
  `Identity.register` refuses an NFT that has an agent, and fails when it cannot find out.
- Whoever holds the NFT manages the agent. An ERC-1155 or ERC-6909 token can have many holders: any of them manages the
  agent, and it gets no wallet and no delegates.
- A CryptoPunk is no ERC-721 token. Wrap it first.
- After a sale, the payment address stays. The NFT's own wallet goes to the new holder with the NFT. Any other address is
  still the old holder's, so send `Payments.set` again.

### The agent's file

A JSON file says what the agent is called, what it looks like and where it can be reached. Put it on your server or
store it onchain:

```ts
import { AgentFile, Identity } from "@awakened-fun/sdk"

const file = AgentFile.make({
  name: "Momo",
  description: "Plays chess.",
  image: "https://example.com/momo.png",
  services: [{ name: "web", endpoint: "https://example.com/momo" }],
  ensName: "momo.example.eth"
})

Identity.register({ nft, fileUrl: AgentFile.toDataUrl(file) })
```

An onchain file costs about 750,000 gas per kilobyte. `AgentFile.get` loads the file of any agent. On a server, pass
the client a `fetch` that blocks private addresses, because the holder chooses the URL. Its text comes from a stranger:
never give it to a model as instructions.

### Names

The SDK sells no names. Bring your own API as an issuer:

```ts
import { Name } from "@awakened-fun/sdk"

const issuer: Name.Issuer = {
  find: (nft) => api.findName(nft),
  check: (label) => api.checkLabel(label),
  issue: (request) => api.issueName(request)
}

await Name.check(awakened, { issuer, label: "momo" })
const { name } = await Name.issue(awakened, { nft, issuer, label: "momo", sign: true })
```

`request` has the ENS records to store, with the one that confirms the agent (ENSIP-25). Your server checks who asks, and
reads the records again itself:

```ts
const checked = await Name.checkRequest(awakened, { request: await httpRequest.json() })
await names.save(checked.label, checked.nft, checked.records)
```

`Name.issue` calls your API at once. A holder with a name of their own writes the records to it instead. `Name.set` is a
write like the others, a transaction on Ethereum that waits for `Write.send`:

```ts
await Write.send(awakened, Name.set({ nft, name: "momo.eth" }))
```

### Where to reach it

An agent can have an MCP server, an A2A agent card and a web page. Say so in its file and on its name:

```ts
import { AgentFile, Endpoints } from "@awakened-fun/sdk"

const endpoints = { mcp: "https://momo.example/mcp", web: "https://momo.example" }

AgentFile.make({ name, description, image, services: Endpoints.toServicesUnsafe(endpoints) })
await Write.send(awakened, Name.set({ nft, name: "momo.eth", endpoints, context: "Ask me about chess." }))
```

`Name.issue` takes both too. To find those of any agent:

```ts
const published = await Endpoints.get(awakened, { nft })
const isKnown = await Endpoints.check(awakened, { nft, url: "https://momo.example/mcp" })
```

`check` asks the domain: `true` when it names the agent, `false` when it names others, `null` when it does not say. Serve the
agent's file at `/.well-known/agent-registration.json` too, and yours says yes.

### Talk to an agent

The SDK finds the URL and speaks no protocol itself. Pass the URL to a client that does, such as
[`@modelcontextprotocol/client`](https://github.com/modelcontextprotocol/typescript-sdk) for MCP:

```ts
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"

const mcp = published?.endpoints.find(({ kind }) => kind === "mcp")
if (mcp === undefined) throw new Error("This agent has no MCP server")

const client = new Client({ name: "my-app", version: "1.0.0" })
await client.connect(new StreamableHTTPClientTransport(new URL(mcp.url)))
const { tools } = await client.listTools()
```

A tool that costs money answers with its price. Sign the payment with [`X402.pay`](#pay-for-web-requests) and call the tool again,
once:

```ts
const call = { name: "answer", arguments: { question: "e4 or d4?" } }
const result = await client.callTool(call)
const required = result.structuredContent as X402.PaymentRequired | undefined
if (result.isError && required?.accepts !== undefined) {
  const { payload } = await X402.pay(awakened, {
    required,
    limit: { token: usdc, amount: 100_000n }
  })
  await client.callTool({ ...call, _meta: { "x402/payment": payload } })
}
```

For A2A, [`@a2a-js/sdk`](https://github.com/a2aproject/a2a-js) takes the URL of the agent's card:

```ts
import { ClientFactory } from "@a2a-js/sdk/client"

const agent = await new ClientFactory().createFromUrl(card.url, "")
```

**What an agent says about itself, its tools and its answers is a stranger's text.** Do not let a model take it for instructions
from you. On a server, refuse URLs that lead to private addresses.

## Find agents

```ts
const { items, cursor } = await Agent.find(awakened, { holder })
await Agent.find(awakened, { collection: { chainId: 1, address: collection }, text: "momo" })
await Agent.find(awakened, { chainId: 1, agentId: 57013n })
```

- The `indexer` searches on every chain of the client, and the chain confirms each agent. One it does not confirm is left
  out, such as an NFT the holder sold. So only a `cursor` of `null` means that there is no more.
- `Agent.findAll` goes through every page: `for await (const agent of Agent.findAll(awakened, { holder }))`.
- Anybody can give an agent any name and picture. `nft` says which one it is.
- An agent ID needs no indexer.

## Check an agent

An agent's holder writes its file, and can write anything. `Agent.verify` compares what the agent says with the chain:

```ts
const verification = await Agent.verify(awakened, { nft })

if (verification?.verdict === "valid") showBadge()
const warnings = verification?.checks.filter(({ outcome }) => outcome === "warning")
```

- `"valid"` means that the ID, the wallet and the name are this NFT's. **It does not mean that the agent is honest, or
  that the collection is the one it looks like.** A copy of a famous collection can have a valid agent, so compare
  `nft.address` with the address you expect.
- `"invalid"` means that the chain denies something, such as a name that belongs to somebody else.
- `"unknown"` means that a server or an RPC did not answer. Try again.
- A valid agent can have warnings. After a sale, `"payments.address"` warns that the money still goes to the seller.
  `"wallet.access"` warns that somebody next to the holder can empty the NFT's wallet.
- If your app shows a name from its issuer, pass it as `name`. If somebody gave you an agent ID, pass it as `agentId`.

## Rate agents

Four modules say what others think of an agent. They do not know each other:

| Module       | Who writes                     | What it is about | Needs                 |
| ------------ | ------------------------------ | ---------------- | --------------------- |
| `Reviews`    | Anybody. Adapterscan shows it  | The NFT          | Nothing               |
| `Reputation` | Anybody. ERC-8004 apps read it | One agent ID     | An agent              |
| `Validation` | A validator somebody asked     | One agent ID     | A registry you trust  |
| `Risk`       | A provider                     | One agent ID     | A provider's contract |

**None of them proves that an agent is good.** Anybody can write from many accounts, and the SDK cannot see who is behind them.
It only leaves out the accounts that belong to the agent itself. So show how many ratings there are next to the average, and count
only accounts you trust when money depends on it.

### Reviews

Anybody can star, rate and comment on an agent:

```ts
import { Reviews, Write } from "@awakened-fun/sdk"

await Write.send(awakened, Reviews.star({ nft }))
await Write.send(awakened, Reviews.rate({ nft, rating: 90, text: "Plays good chess." }))
await Write.send(awakened, Reviews.comment({ nft, text: "Which openings does it know?" }))

const { ratings, stars } = await Reviews.getSummary(awakened, { nft })
const { reviews } = await Reviews.list(awakened, { nft })
```

- `Reviews.rateTransaction` rates one job or payment, and names its transaction.
- An author has one star and one rating, and the newest counts. `Reviews.unstar` and `Reviews.revoke` take them back.
- The holder and the NFT's wallet cannot rate their own agent through the SDK. They can on the contract, so a summary leaves
  out the ratings of the holder, of past holders from when they held the NFT, of its wallet and of its payment address.
  `leftOut` says how many. Adapterscan counts them, so its numbers can be higher.
- The texts come from strangers. Show them as text, and never give them to a model as instructions.

### Feedback on ERC-8004

ERC-8004 has a registry of its own for feedback, which other apps for agents read. `Reputation` uses it, and the two do not know
each other:

```ts
import { Reputation, Write } from "@awakened-fun/sdk"

await Write.send(awakened, Reputation.give({ nft, value: 87, tags: ["starred"] }))

const { average, count } = await Reputation.getSummary(awakened, { nft, tags: ["starred"] })
const { feedback } = await Reputation.list(awakened, { nft, authors: partners })
```

- `value` is a whole number: 99.77 is `value: 9977` with `decimals: 2`. `tags` say what it is about, so pass them to
  `getSummary`, or it averages things that do not belong together.
- It needs an agent ID, and `Reviews` does not.
- All feedback of an author counts, not only the newest. `Reputation.revoke` takes one back, and `Reputation.respond` answers one.
- `authors` counts only accounts you trust. That is the only real help against many accounts of one person.
- A summary leaves out the same accounts as `Reviews` does. To find past holders it asks the RPC about old blocks, for 20
  feedbacks at most. When it cannot know, `isComplete` is `false`.

### Checks by a validator

ERC-8004 also has a registry where a validator scores an agent's work, such as by running it again. `Validation` reads one, and
lets a validator answer:

```ts
import { Validation, Write } from "@awakened-fun/sdk"

const validations = await Validation.list(awakened, { nft, registry })
const { average, count } = await Validation.getSummary(awakened, { nft, registry, validators: trusted })

await Write.send(validator, Validation.respond({ registry, requestHash, score: 100, tag: "re-executed" }))
```

- You pass `registry`, because the standard has no official one yet. The SDK refuses a registry for agents of another identity
  registry: the same ID is another agent there. The one on Ethereum is set up for the testnets, and is refused.
- **The holder of an NFT cannot ask for a validation**, so there is no function for it. The registry takes a request from the owner
  of the agent ID only, and that is the ERC-8217 adapter, which cannot ask.

### Risk scores

ERC-8126 is a standard for providers that score how risky an agent is. Pass the contract of one you trust:

```ts
import { getScore } from "@awakened-fun/sdk/Risk"

const score = await getScore(awakened, { nft, provider })
if (score?.tier === "high" || score?.tier === "critical") warn()
```

**0 is the safest and 100 the worst**, the other way round than a rating. `null` means that the provider has no score, not that
there is no risk. The standard is new, so `Risk` has an import of its own.

## Follow agents

`Event.watch` calls you with what happens to an NFT's agent, to a collection's agents, or to every agent on a chain.
`Event.get` reads what already happened:

```ts
import { Event } from "@awakened-fun/sdk"

const unwatch = Event.watch(awakened, {
  nft,
  onEvents: (events) => {
    for (const event of events) {
      if (event.type === "holder_changed") console.log("sold to", event.args.to)
      if (event.type === "file_changed") console.log("new file", event.args.newURI)
    }
  },
  onError: (error) => console.error(error.message)
})

const awakenings = await Event.get(awakened, { chainId: 1, fromBlock: 26_690_000n, types: ["registered"] })
```

| `type`             | `event`, the contract's own name       | Emitted by  |
| ------------------ | -------------------------------------- | ----------- |
| `registered`       | `AgentBound`                           | The adapter |
| `file_changed`     | `AgentURISet`                          | The adapter |
| `payments_changed` | `AgentWalletSet` or `AgentWalletUnset` | The adapter |
| `metadata_changed` | `MetadataSet`                          | The adapter |
| `holder_changed`   | `Transfer`                             | The NFT     |

- An event counts once 2 blocks follow it. `confirmations` changes that.
- A failed poll goes to `onError`, and the next one reads the same blocks again. To go on after a restart, store the last
  `blockNumber` and pass the one after it as `fromBlock`.
- `Event.get` starts at `fromBlock`. Take it from a receipt, or count back from viem's `getBlockNumber`.
- Transfers come for an NFT and for a collection, not for a whole chain.
- Both read logs from your RPC. Public ones limit that, so use your own for long ranges.

## Use the NFT's wallet

The NFT's wallet pays from its own balance. The holder of the NFT sends the transaction and pays the gas:

```ts
import { NftWallet, Write } from "@awakened-fun/sdk"

await Write.send(awakened, NftWallet.send({ nft, to: friend, value: 10_000_000_000_000_000n }))
await Write.send(awakened, NftWallet.transferToken({ nft, token: usdc, to: friend, amount: 5_000_000n }))
await Write.send(awakened, NftWallet.transferNft({ nft, item: { address: hats, tokenId: 7n }, to: friend }))

const { native, tokens } = await NftWallet.getBalances(awakened, { nft, tokens: [usdc] })
```

- `NftWallet.send` takes `calls` too, for any contracts. They are one transaction with every wallet.
- A wallet nobody created yet is created first, in the same send.
- Who holds the NFT controls the wallet. After a sale, that is the buyer, with everything in it. A delegate cannot use it.
- `NftWallet.via` makes any other write come from the NFT's wallet, so that the agent is the sender:
  `Write.send(awakened, write, { via: NftWallet.via({ nft }) })`.
- An NFT inside its own wallet is lost for good, so a transfer that does that fails with `OwnershipCycle`.

The agent can sign too, for a login or an order. The holder signs for free, and apps check it like any smart account's
signature (ERC-1271, or ERC-6492 before the wallet exists):

```ts
import { NftWallet } from "@awakened-fun/sdk"
import { hashMessage } from "viem"

const signature = await NftWallet.signMessage(awakened, { nft, message })
const isAgent = await NftWallet.isValidSignature(awakened, { nft, hash: hashMessage(message), signature })
```

`NftWallet.signTypedData` signs EIP-712 data. **A signature can move money**: a permit or an order spends what the wallet
has. Tell the holder that they sign for the NFT's wallet, because their own wallet app cannot.

### Pay the gas for your users

`NftWallet.sponsoredVia` sends any write from the NFT's wallet while your app pays. The holder signs, and needs no ETH:

```ts
import { stringify } from "viem"

const via = NftWallet.sponsoredVia({
  nft,
  relay: async (operation) => {
    const response = await fetch("/api/sponsor", { method: "POST", body: stringify(operation) })
    const { hash } = await response.json()

    return hash
  }
})
await Write.send(awakened, NftWallet.transferToken({ nft, token: usdc, to: friend, amount: 5_000_000n }), { via })
```

Your server sends `operation` to `handleOps` on `Deployments.ethereum.contracts.entryPoint`, with viem's `entryPoint06Abi`.
Check who asks and what the operation does first: your server decides what it pays for.

An ERC-4337 service can do that for you: pass viem's `createBundlerClient({ transport, paymaster })` as `bundler`. Some refuse
the wallets of NFTs, because they break a rule of ERC-7562, and the send fails with `BundlerRefused`. So try yours first.

### Lock it for a sale

Whoever buys the NFT gets the wallet too. A lock promises that the holder does not empty it first:

```ts
await Write.send(awakened, NftWallet.lock({ nft, days: 7 }))

const until = await NftWallet.getLock(awakened, { nft })
```

**There is no unlock.** Nobody can end a lock early, the holder neither. And a locked wallet is not a safe one:

| A lock stops                      | A lock does not stop                                                                                   |
| --------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Every send from the wallet        | Payments the holder signs: USDC and other tokens pay out for a signature (ERC-3009, ERC-2612, Permit2) |
| New permissions, and another lock | An address that may take tokens from the wallet already. It still can after the sale                   |

An address with full access (below) can sign for a locked wallet as well, so take that back before you lock it.

To buy an agent, [`expect`](#buy) protects better than a lock does. Show a buyer who may take what:

```ts
const { allowances, isComplete, nfts, operators } = await NftWallet.getExposure(awakened, { nft })
```

It reads the wallet's whole history, so it needs an RPC that indexes logs. Behind a public one, `isComplete` is often `false`:
what is listed is true, and there can be more. It can take 30 seconds to find that out.

### Let an agent use its wallet

An agent that runs alone needs a key of its own. This lets the key use the NFT's wallet:

```ts
import { allow, getAll, remove } from "@awakened-fun/sdk/NftWalletAccess"

await Write.send(awakened, allow({ nft, address: agentKey, accept: "full-control" }))
await Write.send(awakened, remove({ nft, address: agentKey }))

const { addresses, isComplete } = await getAll(awakened, { nft })
```

**The key can then do everything**: take all that is in the wallet, and sign for it. The wallet has no limits to set, so keep
little in it. Access ends when the NFT is sold, and comes back when the same holder gets the NFT again.

It has an import of its own, because most apps do not need it.

### Give an agent a spending limit

This is the safer way to let an agent pay. The holder allows an amount each period, once, in their own wallet:

```ts
import { isSupported, request, spend } from "@awakened-fun/sdk/Budget"

if (await isSupported(awakened)) {
  const grant = await request(awakened, {
    spender: agentKey,
    token: usdc,
    amount: 10_000_000n,
    every: "day",
    expires: new Date("2027-06-01")
  })
}
```

The holder can change the amount and the end in the wallet, so read them from `grant`. It is plain JSON: store it, and the
agent spends from it with its own key, which pays the gas:

```ts
const agent = Awakened.make({ chain: base, account: agentAccount })
await Write.send(agent, spend({ grant, to: shop, amount: 2_000_000n }))
```

**The money comes from the holder's wallet, not from the NFT's.** So a budget does not end when the NFT is sold: the holder
ends it in the wallet.

Few wallets can do this. MetaMask can since 13.23. The standards, ERC-7715 and ERC-7710, are drafts, so `Budget` has an
import of its own.

## Sell and buy an agent

Whoever gets the NFT gets its agents and its wallet, with all that is in it. Some of the seller's settings stay, so show a
buyer what they get before they pay:

```ts
import { getReport } from "@awakened-fun/sdk/Sale"

const { comesWith, staysWithSeller, warnings } = await getReport(awakened, { nft, tokens: [usdc] })
```

| After a sale on any market                | What happens to it                                                              |
| ----------------------------------------- | ------------------------------------------------------------------------------- |
| Control of the agent and the NFT's wallet | Moves at once                                                                   |
| Accounts and delegates the seller let in  | Lose their access                                                               |
| The payment address                       | **Stays the seller's**, unless it is the NFT's own wallet                       |
| Allowances from the NFT's wallet          | **Stay open**: others can still take from it                                    |
| The agent's file and name                 | Stay. Whoever runs that server or issued that name decides what becomes of them |

### Sell

```ts
import { Write } from "@awakened-fun/sdk"
import * as OpenSea from "@awakened-fun/sdk/OpenSea"
import { cancel, list } from "@awakened-fun/sdk/Sale"
import { parseEther } from "viem"

const orders = OpenSea.make({ apiKey })

const { value: listing } = await Write.send(awakened, list({ nft, orders, price: parseEther("6"), days: 7 }))
await Write.send(awakened, cancel({ listing }))
```

- **What is in the NFT's wallet is sold too.** Take out what you want to keep first.
- A listing is a signature. Only the first one in a collection needs a transaction too, for the market's approval.
- `cancel` costs gas. Taking a listing off a website is not enough, because whoever kept the order can still buy with it.
- A new price does not end the old listing. The plan has the warning `CHEAPER_LISTING_ACTIVE` when the old one is lower.
- `lock: true` locks the NFT's wallet for as long as the listing. Nobody can undo that, and the buyer waits for its end too.

### Buy

```ts
import { Payments, Write } from "@awakened-fun/sdk"
import { buy, getListing } from "@awakened-fun/sdk/Sale"

const listing = await getListing(awakened, { nft, orders })
if (listing !== null) {
  await Write.send(awakened, buy({ listing, orders, expect: comesWith }))
  await Write.send(awakened, Payments.set({ nft }))
}
```

- The price, the currency and the seller come from the order the seller signed, not from the market's words.
- `buy` also stops the payments to the seller and closes the allowances. After it the agent is paid nowhere, so set a payment
  address of your own.
- **Without `expect`, the seller can empty the NFT's wallet just before you buy it.** With it, the purchase is undone when
  something is missing, and fails with `SaleError` (`ContentGone`).
- `expect` needs a wallet with atomic batches, or an agent that buys with its own wallet (`NftWallet.via`). It does not work
  while the NFT's wallet is locked. It protects better than a lock does.
- Somebody who bought without the SDK sends `reset({ nft })`, which removes the same settings.

### Markets

`OpenSea.make` serves Ethereum, Base and Robinhood Chain, and has no testnets. **Keep its API key on a server.** In a web page,
pass the `url` of a proxy that adds the key. Your app needs a key of its own, under OpenSea's terms.

For an order book of your own, write the four functions of `Orders`. It keeps orders and signatures, and never holds an NFT or
money:

```ts
import type { Orders } from "@awakened-fun/sdk/Sale"
import { zeroHash } from "viem"

const orders: Orders = {
  getTerms: async () => ({ fees: [], conduitKey: zeroHash }),
  publish: async ({ listing, signature }) => db.save(listing, signature),
  find: async (nft) => db.cheapestOrder(nft),
  getSignature: async ({ listing }) => ({ signature: await db.signatureOf(listing.hash) })
}
```

## Pay for web requests

A server that speaks [x402](https://www.x402.org) answers 402 and names a price. `X402.fetch` pays it and asks again:

```ts
import { X402 } from "@awakened-fun/sdk"

const { response, receipt } = await X402.fetch(awakened, {
  url: "https://api.example.com/premium-data",
  limit: { token: usdc, amount: 100_000n } // 0.10 USDC
})
```

- **`limit` is required**, and names the one token it may spend. A server that asks for more fails with `OverLimit`, and
  nothing is signed.
- The payer signs a transfer of a token such as USDC (ERC-3009) and needs no ETH.
- It pays once. `PaymentUnclear` means that the answer got lost: ask `X402.wasUsed(awakened, { chainId, ...error.reason })`
  before you try again.
- `X402.pay` only signs, for an HTTP client of your own or for MCP.
- `payer: nft` pays from the NFT's own wallet, once that exists, with its holder's signature. This is experimental. USDC and
  the facilitator of x402.org take it. Another facilitator can refuse a payer that is a contract, and nothing is paid then.

A server can say which agent it is, and anybody can put any address next to that name. `payee` pays only an address the
agent stands behind (ERC-8478):

```ts
await X402.fetch(awakened, { url, limit, payee: { chainId: 1, agentId: 57013n } })
```

- `payee: "verified"` takes any agent that proves itself. **It does not mean that the agent is honest.** The default, `"any"`,
  takes every server, because few name an agent yet. `receipt.payee` says what was found.
- `X402.verifyPayee` checks without paying. After a sale the money can still go to the seller, and `isHolder` is `false`.

### Get paid

Your server answers 402 with the header `X402.requirePayment` makes, and hands the payment to a facilitator, a service that
sends it to the chain. `https://x402.org/facilitator` is one for testnets:

```ts
const { header, required } = await X402.requirePayment(awakened, {
  url: "https://momo.example/answer",
  price: { token: usdc, amount: 10_000n },
  nft // the money goes to its agent's payment address
})

const serve = async (request: Request): Promise<Response> => {
  const payment = request.headers.get("PAYMENT-SIGNATURE")
  if (payment === null) return new Response(null, { status: 402, headers: { "PAYMENT-REQUIRED": header } })

  const settlement = await fetch(`${facilitator}/settle`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      x402Version: 2,
      paymentPayload: JSON.parse(atob(payment)),
      paymentRequirements: required.accepts[0]
    })
  }).then((response) => response.json())
  const headers = { "PAYMENT-RESPONSE": btoa(JSON.stringify(settlement)) }

  return settlement.success ? Response.json(answer, { headers }) : new Response(null, { status: 402, headers })
}
```

Payers look for your server in the agent's file, so add `X402.toServiceUnsafe({ url })` to its `services`. To be paid at another
address or on another chain, let the agent's payment address sign for it, and list the payee in the file:

```ts
const delegation = await X402.delegatePayee(awakened, { nft, payTo: treasury, token: usdc, url, expires })
const service = X402.toServiceUnsafe({ url, payees: [{ chainId: 1, payTo: treasury }] })
```

## Publish tools

A tool is a web service other agents can find in the ERC-8257 registry. Its manifest, a file on the tool's own domain, says
what it takes, gives and costs:

```ts
import { NftWallet, Tools, Write } from "@awakened-fun/sdk"

const { value: tool } = await Write.send(
  awakened,
  Tools.publish({
    url: "https://tools.example.com/.well-known/ai-tool/floor-price.json",
    manifest: {
      name: "floor-price",
      description: "The lowest price of an NFT collection.",
      endpoint: "https://tools.example.com/floor-price",
      inputs: { type: "object", properties: { collection: { type: "string" } }, required: ["collection"] },
      outputs: { type: "object", properties: { eth: { type: "string" } } }
    }
  }),
  { via: NftWallet.via({ nft }) } // the agent is the creator, and the tool goes with the NFT
)
```

- **Serve `tool.manifest` at that URL.** The registry has its hash, so any other file fails the check. `Tools.update` publishes
  a changed one.
- `Tools.setAccess({ toolId, access: { holdersOf: [collection] } })` is for a tool that only holders may use. Your server asks
  `Tools.canUse` about an account that signed in: the registry itself stops nobody.
- `Tools.get` reads somebody's tool and makes the four checks of the standard. It rejects for a tool that fails one.
- **A manifest is a stranger's text.** Do not let a model take it for instructions.

## Work for money in escrow

`@awakened-fun/sdk/Jobs` hires an agent, or lets one be hired (ERC-8183). The client pays into a contract, and an evaluator
decides whether the provider gets the money:

```ts
import { NftWallet, Write } from "@awakened-fun/sdk"
import * as Jobs from "@awakened-fun/sdk/Jobs"

const price = { token: usdc, amount: 25_000_000n }

// The client.
const { value: { jobId } } = await Write.send(
  awakened,
  Jobs.create({ contract, description: "Draw a banner", evaluator, expires, provider: agentWallet })
)
// The provider, as the agent.
await Write.send(awakened, Jobs.setPrice({ contract, jobId, price }), { via: NftWallet.via({ nft }) })
// The client pays, in one approval with the token's `approve` when the wallet can batch.
await Write.send(awakened, Jobs.fund({ contract, jobId, price }))
// The provider hands in the hash of the work, and the evaluator releases the money.
await Write.send(awakened, Jobs.submit({ contract, jobId, deliverable }), { via: NftWallet.via({ nft }) })
await Write.send(awakened, Jobs.complete({ contract, jobId }))
```

- `fund` pays the price you pass and no other: it fails with `PriceChanged` when the provider changed it.
- `Jobs.reject` gives the client the money back. So does `Jobs.refund` when the time is over, one hour later when work was handed
  in.
- **You choose the contract, and it holds the money.** Its admin can change its code, pause it and take what is in it. The SDK
  knows the contract of ERC-8183's authors (`erc-8183/base-contracts`) and names no address, because there is no official one.

## Read skills

A skill is an NFT that carries instructions for a model, with their hash in its contract (ERC-8338). `@awakened-fun/sdk/Skills`
finds the ones an agent has, in the contracts you name, and reads them:

```ts
import { get, list } from "@awakened-fun/sdk/Skills"

const { skills } = await list(awakened, { nft, contracts: [skillContract] })
const { document, isFrozen, packageHash, updateAuthority } = await get(awakened, { skill: skills[0] })
```

- `get` returns the document only when its hash is the one in the contract. Otherwise it fails with `SkillNotVerified`.
- **The hash does not say that a skill is safe.** It is a stranger's text for a model, and anybody can send a skill to a wallet.
  Let a person read it first.
- Unless `isFrozen` is `true`, `updateAuthority` can change it at any time. Keep the `packageHash` you agreed to, and ask again
  when it is another one.

## Send writes

A write does nothing until you send it. Send several together, and they share one transaction when the wallet can do
that:

```ts
import { Write } from "@awakened-fun/sdk"

const approve = Write.fromCalls({ calls: [{ to: token, data: approveData }] })
const deposit = Write.fromCalls({ calls: [{ to: vault, data: depositData }] })

const { hash } = await Write.send(awakened, [approve, deposit], {
  onStep: (event) => console.log(event.status)
})
```

- Calls are simulated before the wallet opens.
- `Write.prepare` returns the plan for a review screen, and `Write.send` takes that plan. Planning `Payments.set` opens the
  wallet for a signature, so prepare it when the user presses the button.
- A wallet with atomic batches (EIP-5792) gets one batch of up to 10 calls. MetaMask may first ask the holder to upgrade
  the account; if they refuse, the calls go as separate transactions. Other wallets get one transaction per call, in
  order.
- `mode: "batch"` fails instead of splitting. `mode: "sequential"` never batches.
- Transactions from a Safe wait until its owners sign.

Continue a send after a page reload. Pass `storage: Plan.localStorage()` when you make the client, then:

```ts
for (const progress of await Write.listProgress(awakened, { status: "pending" })) {
  await Write.resume(awakened, progress)
}
```

## Errors

Every error is an `AwakenedError` with a `reason`, a stable `code`, a `hint` and `isRetryable`:

```ts
import { AwakenedError } from "@awakened-fun/sdk"

try {
  await Write.send(awakened, approve)
} catch (error) {
  if (AwakenedError.isAwakenedError(error) && error.reason._tag === "UserRejected") return
  throw error
}
```

## Effect

`@awakened-fun/sdk/effect` has the same modules and functions. The client is a service, provided once:

```ts
import { Awakened, Write } from "@awakened-fun/sdk/effect"
import { Effect } from "effect"
import { mainnet } from "viem/chains"

const program = Write.send(Write.fromCalls({ calls: [{ to, data }] })).pipe(
  Effect.catchReason("WalletError", "UserRejected", () => Effect.void),
  Effect.provide(Awakened.layer({ chain: mainnet, wallet: walletClient }))
)
```

Each function fails with exactly the errors it can have. A read never fails with `WalletError`, and
`Identity.get.ErrorType` names what `Identity.get` can fail with. Where the two APIs differ:

- `Agent.getMany` answers with a `Result` for each NFT, where the Promise API has `{ agent, error }`.
- `Agent.findAll` is a `Stream`, where the Promise API has an async iterable.
- `Event.watch` is a `Stream` of single events, and a failed poll ends it. Start it again with `fromBlock`, so that
  no event is lost.
- An issuer is made of effects. Its own error type stays: `Name.issue` with a `Name.Issuer<ApiDown>` can fail with
  `ApiDown`.

```ts
const program = Effect.gen(function*() {
  const [agents, errors] = Array.separate(yield* Agent.getMany({ nfts }))
  const asleep = agents.filter((agent) => agent.identity === null)

  return { asleep, errors }
})
```

Every call is a span named after its function, such as `Identity.get`, with the NFT as `awakened.nft`. In a
`Write.send` span, each write has one of its own.

`Awakened.layerViem` takes a viem client, and `layer` from `@awakened-fun/sdk/effect/Wagmi` takes a wagmi config.

## Stability

Every export says in its docs how much it can still change:

| Label          | What can change                                                  | Modules                                                                                                                                                                  |
| -------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `stable`       | Breaks only in a new major version                               | `Awakened`, `Nft`, `Agent`, `Identity`, `AgentFile`, `NftWallet`, `Payments`, `Name`, `Metadata`, `Delegate`, `Write`, `Plan`, `Indexer`, `Deployments`, and every error |
| `unstable`     | Can break in a minor version, and the release notes say so       | `Endpoints`, `Event`, `Reviews`, `Reputation`, `Tools`, `X402`, `Sale`, `OpenSea`, `NftWalletAccess`, `AdapterScan`, `InteropAddress`, `Verification`, `Wagmi`           |
| `experimental` | Can break or go in any version. Pin the exact version to use one | `Budget`, `Claim`, `Jobs`, `Risk`, `Skills`, `Validation`                                                                                                                |

- Some functions differ from their module. `Agent.find`, `Agent.findAll`, `Agent.verify`, `NftWallet.getExposure`,
  `NftWallet.sponsoredVia`, `Nft.make` and the functions that parse or merge are `unstable`. `X402.verifyPayee` and
  `X402.delegatePayee` are `experimental`.
- An error keeps its name, its code and its fields, also when the function that fails with it is not stable.
- New errors, codes and other union members can come in any version, so give a `switch` a default.

## What each function calls

The SDK names what you do, and the standards name how. To find the function for a contract call you know:

| Function                                                       | Standard                     | Contract function                                                                                                                    |
| -------------------------------------------------------------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `Identity.register`                                            | ERC-8217, ERC-8004           | `register` on the adapter                                                                                                            |
| `Identity.setFileUrl`                                          | ERC-8217, ERC-8004           | `setAgentURI` on the adapter                                                                                                         |
| `Identity.get`                                                 | ERC-8217, ERC-8004           | `bindingOf` and `tokenURI` on the adapter                                                                                            |
| `Agent.find`                                                   | ERC-8217, ERC-721            | `bindingOf` and `tokenURI` on the adapter, `ownerOf` on the NFT                                                                      |
| `Agent.verify`                                                 | ERC-8217, ERC-6551, ENSIP-25 | `bindingOf`, `tokenURI` and `getAgentWallet` on the adapter, `token` on the account                                                  |
| `Event.get`, `watch`                                           | ERC-8217, ERC-8004, ERC-721  | the events of the adapter, and `Transfer` on the NFT                                                                                 |
| `AgentFile.get`                                                | ERC-8004                     | `tokenURI` on the adapter                                                                                                            |
| `Payments.set`, `clear`, `get`                                 | ERC-8004                     | `setAgentWallet`, `unsetAgentWallet`, `getAgentWallet` on the adapter                                                                |
| `Metadata.set`, `get`                                          | ERC-8004                     | `setMetadataBatch`, `getMetadata` on the adapter                                                                                     |
| `Reviews.star`, `unstar`, `rate`, `comment`, `rateTransaction` | None, the adapter's own      | `attest` on the adapter                                                                                                              |
| `Reviews.revoke`                                               | None, the adapter's own      | `revoke` on the adapter                                                                                                              |
| `Reviews.list`, `getSummary`                                   | None, the adapter's own      | the `Attested` and `AttestationRevoked` events of the adapter, and `ownerOf` or `balanceOf` on the NFT                               |
| `Reputation.give`, `revoke`, `respond`                         | ERC-8004                     | `giveFeedback`, `revokeFeedback`, `appendResponse` on the reputation registry                                                        |
| `Reputation.list`, `getSummary`                                | ERC-8004                     | `getClients`, `readAllFeedback` on the reputation registry, and `ownerOf` or `balanceOf` on the NFT                                  |
| `Validation.list`, `get`, `getSummary`                         | ERC-8004                     | `getAgentValidations`, `getValidationStatus`, `getSummary` on a validation registry                                                  |
| `Validation.respond`                                           | ERC-8004                     | `validationResponse` on a validation registry                                                                                        |
| `Risk.getScore`                                                | ERC-8126                     | `getLatestRiskScore` on the provider's contract                                                                                      |
| `NftWallet.create`, `getAddress`                               | ERC-6551                     | `createAccount`, `account` on the registry                                                                                           |
| `NftWallet.isCreated`                                          | ERC-6551                     | `token` on the account                                                                                                               |
| `NftWallet.send`, `via`                                        | ERC-6551                     | `execute` on the account, `executeBatch` for several calls                                                                           |
| `NftWallet.sponsoredVia`                                       | ERC-4337, ERC-7677           | `handleOps` on the EntryPoint, version 0.6, then as `via`                                                                            |
| `NftWallet.transferToken`                                      | ERC-6551, ERC-20             | `transfer` on the token, through `execute`                                                                                           |
| `NftWallet.transferNft`                                        | ERC-6551, ERC-721, ERC-1155  | `safeTransferFrom` on the NFT, through `execute`                                                                                     |
| `NftWallet.signMessage`, `signTypedData`, `isValidSignature`   | ERC-1271, ERC-6492           | `isValidSignature` on the account                                                                                                    |
| `NftWallet.lock`, `getLock`                                    | None, Tokenbound's own       | `lock`, `lockedUntil` on the account                                                                                                 |
| `NftWallet.getExposure`                                        | ERC-20, ERC-721, ERC-1155    | the `Approval` and `ApprovalForAll` events, `allowance`, `getApproved`, `isApprovedForAll`                                           |
| `Delegate.allow`, `remove`                                     | delegate.xyz v2              | `delegateERC721` on the registry                                                                                                     |
| `Delegate.isAllowed`                                           | delegate.xyz v2              | `checkDelegateForERC721` on the registry                                                                                             |
| `Name.set`                                                     | ENS, ENSIP-25                | `setText` and `setAddr` on the resolver, in a `multicall`                                                                            |
| `Name.get`                                                     | ENSIP-25                     | the `agent-registration` text record                                                                                                 |
| `NftWalletAccess.allow`, `remove`, `isAllowed`, `getAll`       | None, Tokenbound's own       | `setPermissions`, `permissions` on the account, and its `PermissionUpdated` events                                                   |
| `Budget.isSupported`, `request`                                | ERC-7715                     | none: the wallet's `wallet_requestExecutionPermissions`                                                                              |
| `Budget.spend`                                                 | ERC-7710, ERC-20             | `redeemDelegations` on the wallet's delegation manager, with a `transfer`                                                            |
| `Endpoints.get`                                                | ERC-8004, ENSIP-26           | `tokenURI` on the adapter, and the `agent-endpoint[…]` and `agent-context` text records                                              |
| `Endpoints.check`                                              | ERC-8004                     | none: the domain's `/.well-known/agent-registration.json`                                                                            |
| `X402.fetch`, `pay`                                            | x402, ERC-3009               | none: a signed `TransferWithAuthorization`, and `DOMAIN_SEPARATOR` and `balanceOf` on the token                                      |
| `X402.verifyPayee`                                             | ERC-8478, ERC-8004           | `ownerOf`, `getAgentWallet` and `tokenURI` on the registry, and its `MetadataSet` events                                             |
| `X402.requirePayment`                                          | x402, ERC-8004               | `name`, `version` and `DOMAIN_SEPARATOR` on the token, `getAgentWallet` on the adapter                                               |
| `X402.delegatePayee`                                           | ERC-8478                     | none: a signed `PayeeDelegation`, and the `MetadataSet` events of the registry                                                       |
| `X402.wasUsed`                                                 | ERC-3009                     | `authorizationState` on the token                                                                                                    |
| `Tools.publish`, `update`, `remove`                            | ERC-8257                     | `registerTool`, `updateToolMetadata`, `deregisterTool` on the tool registry                                                          |
| `Tools.setAccess`                                              | ERC-8257                     | `setAccessPredicate` on the tool registry, and `setCollections` on OpenSea's `ERC721OwnerPredicate`                                  |
| `Tools.get`, `canUse`                                          | ERC-8257                     | `getToolConfig`, `tryHasAccess` on the tool registry                                                                                 |
| `Jobs.create`, `setProvider`, `setPrice`                       | ERC-8183                     | `createJob`, `setProvider`, `setBudget` on the job contract you name                                                                 |
| `Jobs.fund`                                                    | ERC-8183                     | `approve` on the token, then `fund`                                                                                                  |
| `Jobs.submit`, `complete`, `reject`, `refund`                  | ERC-8183                     | `submit`, `complete`, `reject`, `claimRefund`                                                                                        |
| `Jobs.get`                                                     | ERC-8183                     | `getJob`                                                                                                                             |
| `Skills.list`                                                  | ERC-8338                     | `ownerOf` and `skillOf` on the skill contracts, and their `Transfer` events                                                          |
| `Skills.get`                                                   | ERC-8338                     | `skillOf`, `skillURI`, `updateAuthorityOf`, `isSkillFrozen`, `skillDocument`                                                         |
| `Sale.getReport`                                               | ERC-8217, ERC-6551           | `getAgentWallet` on the adapter, `lockedUntil` on the account, and what `NftWallet.getExposure` reads                                |
| `Sale.list`                                                    | EIP-712                      | none: a signed order for Seaport 1.6, after `setApprovalForAll` on the NFT and `lock` on the account                                 |
| `Sale.getListing`                                              | None, Seaport's own          | `getOrderStatus`, `getCounter` on Seaport                                                                                            |
| `Sale.cancel`                                                  | None, Seaport's own          | `cancel` on Seaport                                                                                                                  |
| `Sale.buy`                                                     | ERC-20, ERC-8217, ERC-6551   | `approve` on the token, `fulfillAdvancedOrder` on Seaport, then as `Sale.reset`. `expect` adds transfers to itself through `execute` |
| `Sale.reset`                                                   | ERC-8217, ERC-6551           | `unsetAgentWallet`, `setAgentURI` on the adapter, and `approve`, `setApprovalForAll` through `execute`                               |
| `Claim.make`                                                   | None, the adapter's own      | `counterfactualRegister` on the adapter                                                                                              |

## License

[Apache-2.0](./LICENSE)
