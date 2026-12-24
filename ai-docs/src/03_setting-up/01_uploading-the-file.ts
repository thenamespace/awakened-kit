/**
 * @title Keeping the agent's file on a server
 *
 * Pass `upload` to put the file on your server or IPFS. A file at your own URL can
 * change without a transaction, and nobody pays gas for its bytes.
 */
import { AgentFile, type Awakened, Identity, type Nft, Write } from "@awakened-fun/sdk"

const files = new Map<string, string>()

// Stands for your API: it stores the file and answers with its URL.
const upload: Identity.Upload = async (file) => {
  const id = crypto.randomUUID()
  files.set(id, JSON.stringify(file))

  return `https://example.com/agents/${id}.json`
}

export const program = async (awakened: Awakened.Awakened, nft: Nft.Nft) => {
  const file = AgentFile.make({
    name: "Momo",
    description: "Plays chess.",
    image: "https://example.com/momo.png"
  })

  // The upload runs once, after the NFT was checked and before the wallet opens. A
  // write that is prepared first and sent later uploads one file.
  const { value } = await Write.send(awakened, Identity.register({ nft, file, upload }))

  // For a file that is online already, pass `fileUrl` instead of `file`.
  return { agentId: value.agentId, uploaded: files.size }
}
