/**
 * @title Reading an NFT from a form or a URL
 *
 * `Nft.parse` takes text from outside your code: it checks the address and the
 * token ID, and turns the numbers into what the SDK needs.
 */
import { InputError, Nft } from "@awakened-fun/sdk"

export const program = async () => {
  const query = new URLSearchParams("chainId=1&address=0xBC4CA0EdA7647A8aB7C2061c2E118A18a936f13D&tokenId=2222")

  // The token ID is a `bigint` now. It is larger than a JavaScript number for many
  // collections, so never use `Number` for it.
  const nft = Nft.parse(Object.fromEntries(query))

  try {
    Nft.parse({ chainId: "1", address: "0x123", tokenId: "2222" })
  } catch (error) {
    // Every function of the Promise API throws or rejects with an `AwakenedError`.
    if (!InputError.isInputError(error)) throw error

    return { nft, problem: error.shortMessage }
  }

  return { nft, problem: null }
}
