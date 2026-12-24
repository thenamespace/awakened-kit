## Getting started

Install the SDK with its peer dependencies. Node.js 22.19 or later:

```sh
pnpm add @awakened-fun/sdk@beta viem effect
```

Every call takes a client. It knows the agent contracts on Ethereum, Base, Robinhood Chain and the testnet Sepolia. For
another chain or a local one, pass its contracts as `deployments`.

Most modules come from the main entry. These have an entry of their own, so an application without them stays small:
`Budget`, `Claim`, `Jobs`, `NftWalletAccess`, `OpenSea`, `Risk`, `Sale`, `Skills` and `Wagmi`. Import them whole:

```ts
import * as Sale from "@awakened-fun/sdk/Sale"
```
