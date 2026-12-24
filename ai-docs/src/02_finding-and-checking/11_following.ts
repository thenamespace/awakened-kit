/**
 * @title Following what happens to an agent
 *
 * Read past events, or get a call for each new one: a sale, another file, another
 * payment address. It works for one NFT, a collection or a chain.
 */
import { type Awakened, Awakened as Client, Event, type Nft } from "@awakened-fun/sdk"

export const program = async (awakened: Awakened.Awakened, nft: Nft.Nft) => {
  const unwatch = Event.watch(awakened, {
    nft,
    onEvents: (events) => {
      for (const event of events) {
        // `args` has the values of the contract's own event, named by `event.event`.
        if (event.type === "holder-changed") console.log("sold to", event.args.to)
        if (event.type === "file-changed") console.log("new file", event.args.newURI)
        // Store the last `blockNumber`. After a restart, pass the one after it as
        // `fromBlock`, and no event is lost.
      }
    },
    // A failed poll ends here, and the next one reads the same blocks again.
    onError: (error) => console.error(error)
  })

  const latest = await Client.viemClient(awakened).request({ method: "eth_blockNumber" })
  const past = await Event.get(awakened, {
    nft,
    // Take it from a receipt when you have one. Public RPCs limit how many blocks
    // you may ask for.
    fromBlock: BigInt(latest) > 1_000n ? BigInt(latest) - 1_000n : 0n
  })
  unwatch()

  return past.map(({ blockNumber, type }) => ({ blockNumber, type }))
}
