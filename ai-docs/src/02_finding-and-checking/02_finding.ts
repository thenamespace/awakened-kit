/**
 * @title Finding agents
 *
 * List the agents of an account, of a collection, or those with some words in
 * their name or description. An agent has to match every filter.
 */
import { Agent, type Awakened } from "@awakened-fun/sdk"
import type { Address } from "viem"

export const program = async (awakened: Awakened.Awakened, holder: Address) => {
  // One page. Pass its `cursor` for the next one.
  const { cursor, items } = await Agent.find(awakened, { holder, limit: 20 })

  // Every page, one after the other. The next one loads when it is needed.
  const names: Array<string> = []
  for await (const { profile } of Agent.findAll(awakened, { text: "chess", chains: [1] })) {
    // Anybody can give an agent any name and picture. The NFT says which one it is.
    names.push(profile?.name ?? "No name")
    if (names.length === 100) break
  }

  // By its ID. This one needs no indexer.
  const byId = await Agent.find(awakened, { chainId: 1, agentId: 57013n })

  return { items, cursor, names, agent: byId.items[0] ?? null }
}
