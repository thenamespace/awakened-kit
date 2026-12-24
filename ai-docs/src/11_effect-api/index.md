---
title: "The Effect API"
description: "The same modules for applications written with Effect: layers, typed errors, streams and spans."
---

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
