# @awakened/sdk

Turn an NFT you already own into an onchain agent.

The SDK is in development and not on npm yet. Today it makes a client and sends any contract calls with it. The
functions that make and manage agents come next, on top of these.

## Install

```sh
pnpm add @awakened/sdk effect viem
```

`effect` and `viem` are peer dependencies. Add `wagmi` 3 to make a client from a wagmi config. Node.js 22.19 or later.

## Make a client

From viem transports, with a wallet for writes:

```ts
import { Awakened } from "@awakened/sdk"
import { http } from "viem"
import { base, mainnet } from "viem/chains"

const awakened = Awakened.make({
  chain: mainnet,
  transports: { [mainnet.id]: http(mainnetUrl), [base.id]: http(baseUrl) },
  wallet: walletClient
})
```

From a viem client you already have:

```ts
const awakened = Awakened.fromViem(walletClient)
```

From a wagmi config. The client follows the connected account:

```ts
import { fromConfig } from "@awakened/sdk/Wagmi"

const awakened = fromConfig(wagmiConfig)
```

One client works on every chain. It knows the agent contracts on Ethereum, Base and Robinhood Chain; pass `deployments`
for another chain or a devnet. A chain without a transport uses its public RPC, which is rate limited, so pass
`transports` in production.

## Send writes

A write does nothing until you send it. Send several together, and they share one transaction when the wallet can do
that:

```ts
import { Write } from "@awakened/sdk"

const approve = Write.fromCalls({ calls: [{ to: token, data: approveData }] })
const deposit = Write.fromCalls({ calls: [{ to: vault, data: depositData }] })

const { hash } = await Write.send(awakened, [approve, deposit], {
  onStep: (event) => console.log(event.status)
})
```

- Calls are simulated before the wallet opens.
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
import { AwakenedError } from "@awakened/sdk"

try {
  await Write.send(awakened, approve)
} catch (error) {
  if (AwakenedError.isAwakenedError(error) && error.reason._tag === "UserRejected") return
  throw error
}
```

## Effect

`@awakened/sdk/effect` has the same modules and functions. The client is a service, provided once:

```ts
import { Awakened, Write } from "@awakened/sdk/effect"
import { Effect } from "effect"
import { mainnet } from "viem/chains"

const program = Write.send(Write.fromCalls({ calls: [{ to, data }] })).pipe(
  Effect.catchReason("WalletError", "UserRejected", () => Effect.void),
  Effect.provide(Awakened.layer({ chain: mainnet, wallet: walletClient }))
)
```

`Awakened.layerViem` takes a viem client, and `layer` from `@awakened/sdk/effect/Wagmi` takes a wagmi config.

## License

[Apache-2.0](./LICENSE)
