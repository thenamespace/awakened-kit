# Setting an agent up

| Step                   | Function                   | Needs                                          |
| ---------------------- | -------------------------- | ---------------------------------------------- |
| Give it an ID          | `Identity.register`        | The NFT's holder, or a delegate                |
| Create its wallet      | `NftWallet.create`         | Nothing. `Payments.set` does it too            |
| Get paid               | `Payments.set`             | An agent. The receiving address signs for free |
| Name it                | `Name.issue` or `Name.set` | An agent                                       |
| Store values onchain   | `Metadata.set`             | An agent                                       |
| Let a server manage it | `Delegate.allow`           | The NFT's holder                               |

- **The link is permanent.** `Identity.register` refuses an NFT that has an agent, and fails when it cannot find out.
- Whoever holds the NFT manages the agent. An ERC-1155 or ERC-6909 token can have many holders: each of them manages the
  agent, and it gets no wallet and no delegates.
- A CryptoPunk is no ERC-721 token. Wrap it first.
- After a sale the payment address stays. The NFT's own wallet goes to the new holder with the NFT. Any other address is
  still the old holder's, so the new one sends `Payments.set` again.
- A file stored onchain costs about 1.2 million gas per kilobyte.

## Names from your own server

In the browser, `issue` posts the request, and your server checks it with `Name.checkRequest`. Turn a refusal of the server
into the SDK's error, or your user reads "try again" for a name that somebody else has:

```ts
const issue: Name.Issuer["issue"] = async (request, { signal }) => {
  const response = await fetch("/api/names", { method: "POST", body: JSON.stringify(request), signal })
  if (response.status === 409) {
    throw new NameError.NameError({ reason: new NameError.LabelTaken({ label: request.label }) })
  }
  if (response.status === 403) throw new NameError.NameError({ reason: new NameError.RequestInvalid({}) })
  // Anything else becomes `IssuerFailed`, which can be tried again.
  if (!response.ok) throw new Error(`The name server answered ${response.status}`)

  return (await response.json()).name
}
```

## Talking to an agent

The SDK finds the URL of an agent's server and speaks no protocol itself. For MCP, pass the URL to
[`@modelcontextprotocol/client`](https://github.com/modelcontextprotocol/typescript-sdk), and for A2A to
[`@a2a-js/sdk`](https://github.com/a2aproject/a2a-js):

```ts
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"

const mcp = published?.endpoints.find(({ kind }) => kind === "mcp")
if (mcp === undefined) throw new Error("This agent has no MCP server")

const client = new Client({ name: "my-app", version: "1.0.0" })
await client.connect(new StreamableHTTPClientTransport(new URL(mcp.url)))
const { tools } = await client.listTools()
```

What the server answers is a stranger's text. On your own server, refuse URLs that lead to private addresses.

## Keeping the agent's file on a server

Pass `upload` to put the file on your server or IPFS. A file at your own URL can
change without a transaction, and nobody pays gas for its bytes.

```ts
import { AgentFile, type Awakened, Identity, type Nft, Write } from "@awakened-fun/sdk"

const files = new Map<string, string>()

// Stands for your API: it stores the file and answers with its URL.
const upload: Identity.Upload = async (file) => {
  const id = crypto.randomUUID()
  files.set(id, JSON.stringify(file))

  return `https://example.com/agents/${id}.json`
}

export const program = async (awakened: Awakened.Awakened, nft: Nft.Nft) => {
  const file = AgentFile.make({
    name: "Momo",
    description: "Plays chess.",
    image: "https://example.com/momo.png"
  })

  // The upload runs once, after the NFT was checked and before the wallet opens. A
  // write that is prepared first and sent later uploads one file.
  const { value } = await Write.send(awakened, Identity.register({ nft, file, upload }))

  // For a file that is online already, pass `fileUrl` instead of `file`.
  return { agentId: value.agentId, uploaded: files.size }
}
```

## Giving an agent an ENS name its holder has

Write the agent's records to a name the holder owns. The agent's file has to say
the name too, because a name only counts when both sides agree.

```ts
import { AgentFile, type Awakened, Identity, Name, type Nft, Write } from "@awakened-fun/sdk"

export const program = async (awakened: Awakened.Awakened, nft: Nft.Nft, name: string) => {
  const file = AgentFile.make({
    name: "Momo",
    description: "Plays chess.",
    image: "https://example.com/momo.png",
    // The first half: the agent says which name it has.
    ensName: name
  })
  await Write.send(awakened, Identity.register({ nft, file }))

  // The second half: the name says which agent it belongs to. It is a transaction
  // on Ethereum, from the account that manages the name.
  await Write.send(awakened, Name.set({ nft, name }))

  // `{ name, isConfirmed: true }` once both are there.
  return await Name.get(awakened, { nft })
}
```

## Issuing names from your own API

The SDK sells no names. Bring an API that issues subnames, and the SDK checks
the label, prepares every record the name needs and proves who asks.

```ts
import { type Awakened, Name, NameError, type Nft } from "@awakened-fun/sdk"

const names = new Map<string, Name.Request>()

const isSame = (a: Name.Request["nft"], b: Name.Request["nft"]) =>
  a.chainId === b.chainId && a.address.toLowerCase() === b.address.toLowerCase() && a.tokenId === b.tokenId

// Stands for your API. An `AwakenedError` it rejects with reaches the application as
// it is, and any other error becomes a `NameError` (`IssuerFailed`).
const issuer: Name.Issuer = {
  // What you issue under. The holder signs it, so no other issuer can use the request.
  parent: "example.eth",
  find: async (nft) => {
    const wanted = { ...nft, tokenId: `${nft.tokenId}` }
    const label = [...names].find(([, request]) => isSame(request.nft, wanted))?.[0]

    return label === undefined ? null : `${label}.example.eth`
  },
  check: async (label) => names.has(label) ? "taken" : "free",
  // Has to succeed again for the same NFT and label, and replace the records.
  issue: async (request) => {
    const taken = names.get(request.label)
    if (taken !== undefined && !isSame(taken.nft, request.nft)) {
      throw new NameError.NameError({ reason: new NameError.LabelTaken({ label: request.label }) })
    }
    names.set(request.label, request)

    return `${request.label}.example.eth`
  }
}

export const program = async (awakened: Awakened.Awakened, nft: Nft.Nft) => {
  const availability = await Name.check(awakened, { issuer, label: "momo" })
  if (availability !== "free") return { name: null, availability }

  // It calls your API at once and sends no transaction. With `sign: true` the
  // holder signs the request for free, so your server knows who asks.
  const { name } = await Name.issue(awakened, { nft, issuer, label: "momo", sign: true })

  return { name, availability }
}
```

## More examples

- **[Checking a name request on your server](./10_name-server.ts)**:
  The other side of an issuer. `Name.checkRequest` checks the signature and that
  its account holds the NFT, and reads the records again from the chain. Whether
  the label is still free is for you to check when you store it.
- **[Saying where an agent can be reached](./11_servers.ts)**:
  Put the agent's MCP server, A2A card and web page into its file, so that others
  find them. An ENS name can have them too, through `Name.set` or `Name.issue`.
- **[Changing an agent, or letting a server do it](./12_changing-an-agent.ts)**:
  Point the agent at another file and store values onchain. A delegate can do both
  for the holder, and can never move the NFT or use its wallet.
