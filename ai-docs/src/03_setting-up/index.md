---
title: "Setting an agent up"
description: "Its file on a server or onchain, an ENS name, MCP and A2A servers, values onchain, and a server that manages it."
---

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
