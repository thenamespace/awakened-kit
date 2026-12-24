export const siteName = "Awakened Studio"

/** Every page, in the order of the menu, as people and search engines see it. */
export const pages = {
  "/": {
    link: "Studio",
    title: siteName,
    description:
      "Design how an NFT wakes up as an onchain agent. Change the pack, the card, the light and the sound, see it live in 3D, and copy the code for your site.",
    image: "/og/studio.jpg",
    imageText: "The words Awakened Studio beside three cards: a Pudgy Penguin, an Azuki and a Moonbird that are awake"
  },
  "/site": {
    link: "On a site",
    title: "On a site",
    description:
      "See the Awakened button on a website, the way a visitor meets it: connect a wallet, pick an NFT, tear its pack open and wake it up.",
    image: "/og/site.jpg",
    imageText: "The words On a site beside a closed foil pack and the Pudgy Penguin that comes out of it"
  },
  "/testnet": {
    link: "Testnet",
    title: "Testnet",
    description:
      "Mint a free test NFT on Sepolia and wake it with your own wallet. It becomes a real ERC-8004 agent, without spending real money.",
    image: "/og/testnet.jpg",
    imageText: "The word Testnet beside the card of a Doodle that is awake"
  },
  "/dashboard": {
    link: "Dashboard",
    title: "Dashboard",
    description:
      "See the NFTs you own on Ethereum, Base and Robinhood Chain, and turn the one you choose into an onchain agent that travels with it.",
    image: "/og/dashboard.jpg",
    imageText: "The word Dashboard beside three cards: a CryptoPunk, a Bored Ape and a CloneX that are awake"
  }
} as const

export type Path = keyof typeof pages
export const paths = Object.keys(pages) as ReadonlyArray<Path>

export const isPage = (path: string): path is Path => Object.hasOwn(pages, path)
