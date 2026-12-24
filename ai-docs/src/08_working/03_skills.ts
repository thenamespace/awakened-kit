/**
 * @title Reading an agent's skills
 *
 * Find the skills in the NFT's wallet and its holder's, and read one. The document comes
 * back only when its hash is the one in the contract.
 */
import type { Awakened, Nft } from "@awakened-fun/sdk"
import * as Skills from "@awakened-fun/sdk/Skills"
import type { Address } from "viem"

export const program = async (awakened: Awakened.Awakened, nft: Nft.Nft, contract: Address) => {
  // Only in the contracts you name.
  const { items: [skill] } = await Skills.list(awakened, { nft, contracts: [contract] })
  if (skill === undefined) return null

  const { document, isFrozen, packageHash } = await Skills.get(awakened, { skill })

  // Show the document to a person before a model reads it. Keep the hash they agreed to:
  // unless the skill is frozen, its author can change it at any time.
  return { document, packageHash, canChange: isFrozen !== true }
}
