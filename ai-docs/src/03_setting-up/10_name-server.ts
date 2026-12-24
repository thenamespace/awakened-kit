/**
 * @title Checking a name request on your server
 *
 * The other side of an issuer. `Name.checkRequest` checks the signature and that
 * its account holds the NFT, and reads the records again from the chain.
 */
import { type Awakened, Name } from "@awakened-fun/sdk"

export const program = async (awakened: Awakened.Awakened, request: Request) => {
  // The body is what `issuer.issue` received in the browser, as JSON.
  const { label, nft, records } = await Name.checkRequest(awakened, { request: await request.json() })

  // Store what `checkRequest` returned and never what the browser sent: anybody can
  // send any records.
  return Response.json({ name: `${label}.example.eth`, tokenId: `${nft.tokenId}`, records })
}
