import { NftSource } from "@awakened-fun/widget"

export const hasAlchemy = import.meta.env.VITE_HAS_ALCHEMY
export const hasOpenSea = import.meta.env.VITE_HAS_OPENSEA

export const alchemy = NftSource.alchemy({ url: "/api/alchemy" })
export const openSea = NftSource.openSea({ url: "/api/opensea" })

/** Collections whose contracts can list what somebody owns, so they need no key. */
export const listable = [
  "0xBC4CA0EdA7647A8aB7C2061c2E118A18a936f13D",
  "0xBd3531dA5CF5857e7CfAA92426877b022e612cf8",
  "0xED5AF388653567Af2F388E6224dC7C4b3241C544",
  "0x8a90CAb2b38dba80c64b7734e58Ee1dB38B8992e"
].map((address) => ({ chainId: 1, address: address as `0x${string}` }))
