# The Effect API

`@awakened-fun/sdk/effect` has the same modules and names as `@awakened-fun/sdk`. Use it only when the application is written
with Effect.

- A function returns an `Effect` that needs the `Awakened` service, and does not take the client: `Agent.get({ nft })`.
  Functions that only make a write, such as `Identity.register`, are the same in both.
- Provide the service once: `Awakened.layer(options)`, `Awakened.layerViem(client, options)`, or `layer(config)` of
  `@awakened-fun/sdk/effect/Wagmi`.
- Each function fails with exactly the errors it can have, and `Identity.get.ErrorType` names them. A read never fails with
  `WalletError`. Catch a family with `Effect.catchTag` and a reason with `Effect.catchReason`. Retry with
  `Effect.retry({ while: (error) => error.isRetryable })`.
- Every call is a span named after its function, such as `Identity.get`, with the NFT as `awakened.nft`. In a `Write.send` span
  each write has one of its own.

Where the two APIs differ:

- What throws in the Promise API, such as `Nft.parse`, returns a `Result`.
- `Agent.getMany` answers with a `Result` for each NFT, not `{ agent, error }`.
- `Agent.findAll` is a `Stream`, not an async iterable.
- `Event.watch` is a `Stream` of single events, and a failed poll ends it. Start it again with `fromBlock`, so that no event is
  lost.
- `Name.Issuer`, `Identity.Upload` and `Write.via` are made of effects. Their own error types stay: `Name.issue` with a
  `Name.Issuer<ApiDown>` can fail with `ApiDown`.
- There is no `signal`. Interrupt the fiber.

## Reading and writing with Effect

Find the NFTs without an agent, register one, and handle a rejected signature by its
reason.

```ts
import type { Awakened as Client, Nft } from "@awakened-fun/sdk"
import { Agent, AgentFile, Awakened, Identity, Write } from "@awakened-fun/sdk/effect"
import { Array, Effect, Layer } from "effect"

const awakenFirst = Effect.fn("awakenFirst")(function*(nfts: ReadonlyArray<Nft.Nft>) {
  // One `Result` per NFT: an NFT that fails does not fail the others.
  const [agents, errors] = Array.separate(yield* Agent.getMany({ nfts }))
  yield* Effect.forEach(errors, (error) => Effect.logWarning(error))

  const asleep = agents.find(({ identity }) => identity === null)
  if (asleep === undefined) return null

  const file = AgentFile.make({ name: "Momo", description: "Plays chess.", image: "https://example.com/momo.png" })
  const { value } = yield* Write.send(Identity.register({ nft: asleep.nft, file }))

  return value.agentId
}, Effect.catchReason("WalletError", "UserRejected", () => Effect.succeed(null)))

// An application provides `Awakened.layer({ chain, transports, wallet })` once, at its entry
// point. A client of the Promise API is the service's value too, so both can share one.
export const program = (awakened: Client.Awakened, nft: Nft.Nft) =>
  Effect.runPromise(awakenFirst([nft]).pipe(Effect.provide(Layer.succeed(Awakened.Awakened, awakened))))
```
