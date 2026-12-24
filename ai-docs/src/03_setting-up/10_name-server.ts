/**
 * @title Checking a name request on your server
 *
 * The other side of an issuer. `Name.checkRequest` checks the signature and that
 * its account holds the NFT, and reads the records again from the chain. Whether
 * the label is still free is for you to check when you store it.
 */
import { type Awakened, Name } from "@awakened-fun/sdk"

export const program = async (awakened: Awakened.Awakened, request: Request) => {
  // The body is what `issuer.issue` received in the browser, as JSON.
  const { label, nft, records } = await Name.checkRequest(awakened, {
    request: await request.json(),
    // The name you issue under. A request the holder signed for another issuer is refused.
    parent: "example.eth"
  })

  // Store what `checkRequest` returned and never what the browser sent: anybody can
  // send any records.
  return Response.json({ name: `${label}.example.eth`, tokenId: `${nft.tokenId}`, records })
}
