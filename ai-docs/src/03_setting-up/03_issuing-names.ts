/**
 * @title Issuing names from your own API
 *
 * The SDK sells no names. Bring an API that issues subnames, and the SDK checks
 * the label, prepares every record the name needs and proves who asks.
 */
import { type Awakened, Name, NameError, type Nft } from "@awakened-fun/sdk"

const names = new Map<string, Name.Request>()

const isSame = (a: Name.Request["nft"], b: Name.Request["nft"]) =>
  a.chainId === b.chainId && a.address.toLowerCase() === b.address.toLowerCase() && a.tokenId === b.tokenId

// Stands for your API. An `AwakenedError` it rejects with reaches the application as
// it is, and any other error becomes a `NameError` (`IssuerFailed`).
const issuer: Name.Issuer = {
  // What you issue under. The holder signs it, so no other issuer can use the request.
  parent: "example.eth",
  find: async (nft) => {
    const wanted = { ...nft, tokenId: `${nft.tokenId}` }
    const label = [...names].find(([, request]) => isSame(request.nft, wanted))?.[0]

    return label === undefined ? null : `${label}.example.eth`
  },
  check: async (label) => names.has(label) ? "taken" : "free",
  // Has to succeed again for the same NFT and label, and replace the records.
  issue: async (request) => {
    const taken = names.get(request.label)
    if (taken !== undefined && !isSame(taken.nft, request.nft)) {
      throw new NameError.NameError({ reason: new NameError.LabelTaken({ label: request.label }) })
    }
    names.set(request.label, request)

    return `${request.label}.example.eth`
  }
}

export const program = async (awakened: Awakened.Awakened, nft: Nft.Nft) => {
  const availability = await Name.check(awakened, { issuer, label: "momo" })
  if (availability !== "free") return { name: null, availability }

  // It calls your API at once and sends no transaction. With `sign: true` the
  // holder signs the request for free, so your server knows who asks.
  const { name } = await Name.issue(awakened, { nft, issuer, label: "momo", sign: true })

  return { name, availability }
}
