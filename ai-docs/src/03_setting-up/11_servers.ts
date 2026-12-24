/**
 * @title Saying where an agent can be reached
 *
 * Put the agent's MCP server, A2A card and web page into its file, so that others
 * find them. An ENS name can have them too, through `Name.set` or `Name.issue`.
 */
import { AgentFile, type Awakened, Endpoints, Identity, type Nft, Write } from "@awakened-fun/sdk"

export const program = async (awakened: Awakened.Awakened, nft: Nft.Nft) => {
  const endpoints = { mcp: "https://momo.example/mcp", web: "https://momo.example" }
  const file = AgentFile.make({
    name: "Momo",
    description: "Plays chess.",
    image: "https://momo.example/momo.png",
    services: Endpoints.toServices(endpoints)
  })
  await Write.send(awakened, Identity.register({ nft, file }))

  // Serve the same file at `https://momo.example/.well-known/agent-registration.json`.
  // `Endpoints.check` then answers `true` for this domain.
  return await Endpoints.get(awakened, { nft })
}
