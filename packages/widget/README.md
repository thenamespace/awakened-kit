# @awakened-fun/widget

A button any website can embed to turn a visitor's NFT into an onchain agent.

The widget is in development and not on npm yet.

It is a custom element built with [Lit](https://lit.dev), so it works on any site, with or without a framework. Its
styles live in a shadow root, so the site's CSS and the widget's never touch. The pack is drawn with
[three.js](https://threejs.org), and the chain calls go through [`@awakened-fun/sdk`](../sdk/README.md).

## Put it on a page

```ts
import { AwakenButton } from "@awakened-fun/widget"

AwakenButton.define()

const button = document.createElement("awakened-button") as AwakenButton.AwakenButton
button.account = account // null when nobody is connected
button.nfts = nfts // undefined while they load
button.appearance = { preset: "holo" }
button.actions = {
  connect: () => openYourWalletDialog(),
  awaken: async (nft) => ({ agentId: "22791", wallet: "0x…" }),
  name: async (nft, name) => "named"
}
document.body.append(button)
```

What opening needs (three.js, the pictures and the sounds) loads when the page is idle, so the first click shows everything
at once. `preload="near"` waits until the pointer is on the button.

The widget shows every step, and your `actions` do the work. They do not call the SDK yet: that is the next part. Set `nft`
instead of `nfts` on the page of one NFT, and `display="inline"` to have it in the page without a button.

## How it looks

`appearance` starts from one of 16 presets and lets you change every part. What you set wins over the preset.

```ts
button.appearance = {
  preset: "classic",
  colors: { mood: "vivid" }, // found in the NFT's picture
  pattern: [{ type: "waves", vary: 1 }, { type: "stars", colors: "accents" }], // or a picture, or your own drawing
  material: { type: "chrome", emboss: 0.6 },
  print: { logo: "/logo.svg", title: "{nft}" },
  card: { layout: "full", holo: "cosmos" },
  light: { field: "aurora", particles: "petals" }
}
```

`preset: "auto"` designs one for each NFT: it reads the picture, tries thousands of combinations and takes the best.
`Design.suggest` gives you several to choose from, and `Design.learn` remembers which ones you like.

A function gives each NFT a look of its own: `appearance = (nft) => ({ … })`. It gets `null` for the button and the steps
before an NFT is chosen. The [playground](../../apps/demo/README.md) has
every setting, and gives you the code for what you made.

## Where the NFTs come from

A visitor picks one of the NFTs they own. A source finds them, and the site says which ones to show:

```ts
import { NftSource } from "@awakened-fun/widget"

const { items, cursor, failures } = await NftSource.list(awakened, {
  owner,
  source: NftSource.alchemy({ url: "/api/nfts" }),
  collections: [{ chainId: 1, address: "0xBC4CA0EdA7647A8aB7C2061c2E118A18a936f13D" }],
  filter: (nft) => nft.traits.some(({ name, value }) => name === "Fur" && value === "Gold")
})
```

| Source                      | Finds                                                              | Needs          |
| --------------------------- | ------------------------------------------------------------------ | -------------- |
| `contracts()`, the default  | Chosen collections whose contract can list its holders' NFTs       | No key         |
| `alchemy({ apiKey })`       | Any NFT on Ethereum, Base, Robinhood Chain and Sepolia             | An Alchemy key |
| `openSea({ apiKey })`       | Any NFT on Ethereum, Base and Robinhood Chain                      | An OpenSea key |
| `fromPromise({ id, list })` | What your own API answers. `make` is the same for an Effect `list` | Your API       |

The pack is drawn from the NFT's picture, so the picture's server has to let other sites read it. OpenSea's does. Alchemy's
often does not, and then the widget tries the original link, which can be slow, and draws the token's number when that fails too.

### Without a key

`contracts()` works for Bored Apes, Pudgy Penguins, Azuki and Doodles. Many newer collections, such as Moonbirds, cannot
be listed this way and fail with `COLLECTION_NOT_LISTABLE`.

It loads names and pictures itself, so give the SDK's client an IPFS gateway of your own. The default one is free and
shared, and pictures go missing when it is busy:

```ts
const awakened = Awakened.make({
  chain: mainnet,
  transports: { [mainnet.id]: http("https://rpc.example.com", { batch: true }) },
  gateways: { ipfs: "https://ipfs.example.com" }
})
```

### Keep a key secret

Anyone who opens the page can read an `apiKey`. Limit it to your site in the provider's settings, or keep it on your
server and pass `url` instead. This route is all that `alchemy({ url: "/api/nfts" })` needs:

```ts
// /api/nfts/[network]/getNFTsForOwner
const networks = ["eth-mainnet", "base-mainnet", "robinhood-mainnet"]

export const GET = async (request: Request) => {
  const { pathname, search } = new URL(request.url)
  const network = networks.find((name) => pathname.endsWith(`/${name}/getNFTsForOwner`))
  if (network === undefined) return new Response(null, { status: 404 })

  const key = process.env.ALCHEMY_API_KEY
  const { body, status } = await fetch(`https://${network}.g.alchemy.com/nft/v3/${key}/getNFTsForOwner${search}`)

  return new Response(body, { status, headers: { "content-type": "application/json" } })
}
```

A source and its filters decide what the widget shows. They protect nothing: a holder can awaken any NFT somewhere else.
