---
title: "Addresses"
description: "Where USDC is on each chain, and where the SDK has the addresses of the agent contracts."
---

## USDC

Circle's own USDC. It has 6 decimals on every chain, so 1 USDC is `1_000_000n`:

| Chain        | Chain ID   | Address                                      |
| ------------ | ---------- | -------------------------------------------- |
| Ethereum     | `1`        | `0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48` |
| Base         | `8453`     | `0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913` |
| Sepolia      | `11155111` | `0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238` |
| Base Sepolia | `84532`    | `0x036CbD53842c5426634e7929541eC2318f3dCF7e` |

Other tokens on Base are called USDC too, such as USDbC. `X402` needs a token with ERC-3009, which these have.

## The agent contracts

`Deployments.ethereum`, `Deployments.base`, `Deployments.robinhood` and `Deployments.sepolia` have the addresses of the ERC-8217 adapter, the ERC-8004
registries and the other contracts the SDK calls. `Deployments.list()` returns all chains, and `Deployments.get({ chainId })` one:

```ts
import { Deployments } from "@awakened-fun/sdk"

const { adapter, identityRegistry } = Deployments.ethereum.contracts
```

For another chain, or a local one, pass a deployment of your own to `Awakened.make({ deployments: { [chainId]: deployment } })`.
`Deployments.issues` says what is wrong with one.
