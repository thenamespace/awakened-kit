---
title: "Setting an agent up"
description: "Its file on a server or onchain, an ENS name, MCP and A2A servers, values onchain, and a server that manages it."
---

| Step                   | Function                   | Needs                                          |
| ---------------------- | -------------------------- | ---------------------------------------------- |
| Give it an ID          | `Identity.register`        | The NFT's holder, or a delegate                |
| Create its wallet      | `NftWallet.create`         | Nothing. Anybody can pay for it                |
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
- A file stored onchain costs about 750,000 gas per kilobyte.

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
