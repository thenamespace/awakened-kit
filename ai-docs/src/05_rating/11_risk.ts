/**
 * @title Reading a risk score
 *
 * A provider scores how risky an agent is (ERC-8126). 0 is the safest and 100 the
 * worst, the other way round than a rating.
 */
import type { Awakened, Nft } from "@awakened-fun/sdk"
import * as Risk from "@awakened-fun/sdk/Risk"
import type { Address } from "viem"

export const program = async (awakened: Awakened.Awakened, nft: Nft.Nft, provider: Address) => {
  const score = await Risk.getScore(awakened, { nft, provider })

  // No score is not the same as no risk.
  if (score === null) return "unknown"

  return score.tier === "high" || score.tier === "critical" ? "warn" : "fine"
}
