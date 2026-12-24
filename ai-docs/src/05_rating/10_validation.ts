/**
 * @title Reading the checks of a validator
 *
 * A validator scores an agent's work, such as by running it again (ERC-8004). Name the
 * registry and the validators you trust: the standard has no official ones yet.
 */
import { type Awakened, type Nft, Validation } from "@awakened-fun/sdk"
import type { Address } from "viem"

export const program = async (awakened: Awakened.Awakened, nft: Nft.Nft, registry: Address, trusted: Address) => {
  const { average, count } = await Validation.getSummary(awakened, { nft, registry, validators: [trusted] })
  const validations = await Validation.list(awakened, { nft, registry })

  // A validator answers with `Validation.respond({ registry, requestHash, score })`.
  return { average, count, open: validations.filter(({ score }) => score === null).length }
}
