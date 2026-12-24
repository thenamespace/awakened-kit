import { type Name, NameError } from "@awakened-fun/sdk"

const key = "awakened-demo-names"

/** The label of each name, with the NFT that has it. */
type Names = Readonly<Record<string, string>>

const read = (): Names => JSON.parse(localStorage.getItem(key) ?? "{}")

const idOf = ({ address, chainId, tokenId }: {
  readonly chainId: number
  readonly address: string
  readonly tokenId: bigint | string
}): string => `${chainId}:${address.toLowerCase()}:${tokenId}`

/** Stands in for a site's name server. The names are kept in this browser, and nobody else can see them. */
export const issuer: Name.Issuer = {
  parent: "test-names.eth",
  find: async (nft) => {
    const label = Object.entries(read()).find(([, owner]) => owner === idOf(nft))?.[0]

    return label === undefined ? null : `${label}.test-names.eth`
  },
  check: async (label) => label === "admin" ? "refused" : read()[label] === undefined ? "free" : "taken",
  issue: async ({ label, nft }) => {
    const names = read()
    const owner = names[label]
    if (owner !== undefined && owner !== idOf(nft)) {
      throw new NameError.NameError({ reason: new NameError.LabelTaken({ label }) })
    }
    localStorage.setItem(key, JSON.stringify({ ...names, [label]: idOf(nft) }))

    return `${label}.test-names.eth`
  }
}
