/**
 * @title Reading and writing with Effect
 *
 * Find the NFTs without an agent, register one, and handle a rejected signature by its
 * reason.
 */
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
