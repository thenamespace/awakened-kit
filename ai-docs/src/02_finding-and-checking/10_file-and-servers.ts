/**
 * @title Reading an agent's file and its servers
 *
 * Load the file of an agent, and find its MCP server, its A2A card and its web
 * page. Ask the domain whether it knows the agent before you trust it.
 */
import { AgentFile, type Awakened, Endpoints, type Nft } from "@awakened-fun/sdk"

export const program = async (awakened: Awakened.Awakened, nft: Nft.Nft) => {
  // `null` without an agent or without a file. A file that does not load rejects
  // with an `AgentError`.
  const file = await AgentFile.get(awakened, { nft })

  // From the file and from the agent's ENS name.
  const published = await Endpoints.get(awakened, { nft })
  const mcp = published?.endpoints.find(({ kind }) => kind === "mcp")

  // `true` when the domain names the agent, `false` when it names others, and
  // `null` when it does not say.
  const isKnown = mcp === undefined ? null : await Endpoints.check(awakened, { nft, url: mcp.url })

  return { services: file?.services ?? [], mcp: mcp?.url ?? null, isKnown }
}
