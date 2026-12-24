# Finding and checking agents

`Agent` reads agents, `Endpoints` finds where they can be reached, and `Event` follows what happens to them.

A search needs the client's indexer, and the chain confirms every agent it names. An agent the chain does not confirm is
left out, such as one whose NFT the holder sold. So a page can have fewer agents than `limit`, or none: only a `cursor` of
`null` means that it was the last.

## Events

`Event.watch` and `Event.get` work for one NFT, a collection or a chain:

| `type`             | `event`, the contract's own name       | Emitted by  |
| ------------------ | -------------------------------------- | ----------- |
| `registered`       | `AgentBound`                           | The adapter |
| `file-changed`     | `AgentURISet`                          | The adapter |
| `payments-changed` | `AgentWalletSet` or `AgentWalletUnset` | The adapter |
| `metadata-changed` | `MetadataSet`                          | The adapter |
| `holder-changed`   | `Transfer`                             | The NFT     |

- An event counts once 2 blocks follow it. `confirmations` changes that.
- Transfers come for an NFT and for a collection, not for a whole chain.
- Both read logs from your RPC. Public ones limit that, so use your own for long ranges.

## Reading many NFTs

Show a list of the user's NFTs with their agents. Each NFT has an answer of its
own, so one that cannot be read never hides the others.

```ts
import { Agent, type Awakened, type Nft } from "@awakened-fun/sdk"

export const program = async (awakened: Awakened.Awakened, nft: Nft.Nft) => {
  const nfts = [nft, { ...nft, tokenId: 2223n }]

  // The answers have the order of `nfts`. The reads share their requests.
  const answers = await Agent.getMany(awakened, { nfts })

  return answers.map(({ agent, error }, index) => {
    // Look at `error` first: an NFT that could not be read may have an agent.
    if (error !== null) return { nft: nfts[index], state: "unknown", canRetry: error.isRetryable }

    return { nft: agent.nft, state: agent.identity === null ? "asleep" : "awake", canRetry: false }
  })
}
```

## Finding agents

List the agents of an account, of a collection, or those with some words in
their name or description. An agent has to match every filter.

```ts
import { Agent, type Awakened } from "@awakened-fun/sdk"
import type { Address } from "viem"

export const program = async (awakened: Awakened.Awakened, holder: Address) => {
  // One page. Pass its `cursor` for the next one.
  const { cursor, items } = await Agent.find(awakened, { holder, limit: 20 })

  // Every page, one after the other. The next one loads when it is needed.
  const names: Array<string> = []
  for await (const { profile } of Agent.findAll(awakened, { text: "chess", chains: [1] })) {
    // Anybody can give an agent any name and picture. The NFT says which one it is.
    names.push(profile?.name ?? "No name")
    if (names.length === 100) break
  }

  // By its ID. This one needs no indexer.
  const byId = await Agent.find(awakened, { chainId: 1, agentId: 57013n })

  return { items, cursor, names, agent: byId.items[0] ?? null }
}
```

## Checking whether an agent is what it says

The holder writes the agent's file and can write anything. Compare it with the
chain before you show a badge or send money.

```ts
import { Agent, type Awakened, type Nft } from "@awakened-fun/sdk"

export const program = async (awakened: Awakened.Awakened, nft: Nft.Nft) => {
  const verification = await Agent.verify(awakened, { nft })
  if (verification === null) return { badge: false, notes: ["The NFT has no agent."] }

  // `valid`: the ID, the wallet and the name are this NFT's.
  // `invalid`: the chain denies something, such as a name of somebody else.
  // `unknown`: a server did not answer. Try again later.
  //
  // `valid` does not mean that the agent is honest, or that the collection is the
  // one it looks like. Compare `nft.address` with the address you expect.
  const badge = verification.verdict === "valid"

  // A valid agent can have warnings. After a sale, `payments.address` warns that
  // the money still goes to the seller.
  const notes = verification.checks
    .filter(({ outcome }) => outcome === "warning" || outcome === "failed")
    .map(({ id, message }) => `${id}: ${message}`)

  return { badge, notes }
}
```

## More examples

- **[Reading an agent's file and its servers](./10_file-and-servers.ts)**:
  Load the file of an agent, and find its MCP server, its A2A card and its web
  page. Ask the domain whether it knows the agent before you trust it.
- **[Following what happens to an agent](./11_following.ts)**:
  Read past events, or get a call for each new one: a sale, another file, another
  payment address. It works for one NFT, a collection or a chain.
