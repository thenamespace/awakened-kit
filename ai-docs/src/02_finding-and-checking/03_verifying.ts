/**
 * @title Checking whether an agent is what it says
 *
 * The holder writes the agent's file and can write anything. Compare it with the
 * chain before you show a badge or send money.
 */
import { Agent, type Awakened, type Nft } from "@awakened-fun/sdk"

export const program = async (awakened: Awakened.Awakened, nft: Nft.Nft) => {
  const verification = await Agent.verify(awakened, { nft })
  if (verification === null) return { badge: false, notes: ["The NFT has no agent."] }

  // `valid`: the ID, the wallet and the name are this NFT's.
  // `invalid`: the chain denies something, such as a name of somebody else.
  // `unknown`: a server did not answer. Try again later.
  //
  // `valid` does not mean that the agent is honest, or that the collection is the
  // one it looks like. Compare `nft.address` with the address you expect.
  const badge = verification.verdict === "valid"

  // A valid agent can have warnings. After a sale, `payments.address` warns that
  // the money still goes to the seller.
  const notes = verification.checks
    .filter(({ outcome }) => outcome === "warning" || outcome === "failed")
    .map(({ id, message }) => `${id}: ${message}`)

  return { badge, notes }
}
