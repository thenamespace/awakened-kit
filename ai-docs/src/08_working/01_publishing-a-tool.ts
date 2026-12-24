/**
 * @title Publishing a tool as the agent
 *
 * Put a web service of the agent into the registry. Sent from the NFT's wallet, the
 * tool belongs to the agent and is sold with the NFT.
 */
import { type Awakened, type Nft, NftWallet, Tools, Write } from "@awakened-fun/sdk"

export const program = async (awakened: Awakened.Awakened, nft: Nft.Nft) => {
  const { value: tool } = await Write.send(
    awakened,
    Tools.publish({
      url: "https://tools.example.com/.well-known/ai-tool/floor-price.json",
      manifest: {
        name: "floor-price",
        description: "The lowest price of an NFT collection.",
        endpoint: "https://tools.example.com/floor-price",
        inputs: { type: "object", properties: { collection: { type: "string" } }, required: ["collection"] },
        outputs: { type: "object", properties: { eth: { type: "string" } } }
      }
    }),
    { via: NftWallet.via({ nft }) }
  )

  // Serve exactly this at the URL. The registry has its hash, so any other file fails
  // the check of `Tools.get`.
  return { toolId: tool.toolId, file: JSON.stringify(tool.manifest) }
}
