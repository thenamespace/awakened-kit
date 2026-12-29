# @awakened-fun/widget

A button any website can embed to turn a visitor's NFT into an Agent NFT.

The widget is in development and not on npm yet.

It is a custom element built with [Lit](https://lit.dev), so it works on any site, with or without a framework. Its
styles live in a shadow root, so the site's CSS and the widget's never touch. It is drawn with WebGPU, without a 3D
library, and the chain calls go through [`@awakened-fun/sdk`](../sdk/README.md).

## Put it on a page

```ts
import { Plan } from "@awakened-fun/sdk"
import * as Wagmi from "@awakened-fun/sdk/Wagmi"
import { AwakenButton, Feature, NftSource } from "@awakened-fun/widget"

AwakenButton.define()

const button = document.createElement("awakened-button") as AwakenButton.AwakenButton
button.config = {
  client: Wagmi.fromConfig(wagmiConfig, { storage: Plan.localStorage() }),
  source: NftSource.alchemy({ url: "/api/nfts" }),
  collections: [{ chainId: 1, address: "0xBC4CA0EdA7647A8aB7C2061c2E118A18a936f13D" }],
  features: [Feature.nftWallet(), Feature.name({ issuer })]
}
button.actions = { connect: () => openYourWalletDialog() }
button.account = account // null when nobody is connected
document.body.append(button)
```

The visitor connects, picks one of their NFTs, opens its pack, cracks its egg or rubs the frost off its ice, and approves in their own wallet. It wakes up once the
chain has confirmed it. Registering an agent cannot be undone, and an NFT that is an agent already is never registered again.

- Make `config` once. Another object makes the widget look for the visitor's NFTs again, which is what you want after a mint.
- Set `account` each time somebody connects or leaves. The widget goes on by itself when your dialog is done.
- With `Plan.localStorage()`, somebody who closed the page too early picks up where they were, and nothing is sent twice.
- On the page of one NFT, set `nft`. Set `nfts` when you find them yourself. `display="inline"` has it in the page, without a button.

### What it loads, and when

| When                                          | What                                                                                         |
| --------------------------------------------- | -------------------------------------------------------------------------------------------- |
| With the page                                 | The button: about 39 kB of JavaScript, and its font (57 kB)                                  |
| When the page is idle                         | The steps and the 3D (90 kB), the visitor's NFTs, and the sounds it can play. One voice of 8 |
| When the pointer or keyboard is on the button | The first scene, drawn where nobody sees it                                                  |

A click opens it at once in any case. Until the 3D is there, a picture of the pack, the egg or the ice flies out of the button and
stands in for it. A site loads the code and the sounds of its own style only.
`preload="near"` loads nothing but the button until somebody comes near it. A `config` brings the SDK and your client with it.

### Browsers it needs

It needs [WebGPU](https://caniuse.com/webgpu): Chrome and Edge 113, Safari 26 and iOS 26, Firefox 141 on Windows and 147 on
Macs with Apple silicon, or later. The page has to be on `https`, or on `localhost`. Any other browser shows the button, and opening
it says so before anybody connects a wallet. The element then sends a `failed` event.

### What waking sets up

You choose the features. The visitor sees no list to tick.

| Feature                 | Does                                                                          |
| ----------------------- | ----------------------------------------------------------------------------- |
| none                    | Registers the agent, with a file made from the NFT                            |
| `nftWallet()`           | Creates the NFT's own wallet, which moves with it when it is sold             |
| `payments({ to })`      | Says where the agent gets paid: its own wallet by default. One more signature |
| `name({ issuer })`      | Asks for a name after waking, and gets it from your API                       |
| `links(linksOf)`        | Puts links in the agent's file                                                |
| `metadata(entriesOf)`   | Stores entries of your own onchain                                            |
| `delegate({ address })` | Lets an address of yours change the agent. It can never move the NFT          |

A wallet that can batch asks once for all of them. Others ask once for each. If only the first is approved, the NFT is awake
and the `awake` event has an `error`. A feature is a plain object, so you can write one: see [Feature.ts](src/Feature.ts).

`file` changes what the agent's file says, and `upload` puts it on your server, which saves the visitor gas.

Once it is awake, the card or the shell turns around. The back has the name, the agent, the wallet and the token, and each one opens its page:
the ENS app, 8004scan, the chain's explorer and OpenSea. Without `name` nobody is asked for one: the front keeps the NFT's own
name, and the back has no name line.

### An NFT that is not revealed yet

The agent's file gets the NFT's name and picture of that moment. So an NFT that is woken before its reveal keeps the placeholder
until its holder pays for a change with `Identity.setFileUrl`. The widget says so before waking one. To leave them out:

```ts
const config = { client, filter: (nft: OwnedNft.OwnedNft) => !OwnedNft.isUnrevealed(nft) }
```

It goes by the name and the links, such as `…/unrevealed.json`, because no standard says it. When a provider is behind, the widget
reads the NFT from its contract again. `NftSource.read(client, { nfts })` does that for a page of your own.

### What the page hears

| Event    | `detail`                                |
| -------- | --------------------------------------- |
| `step`   | `{ step, nft }`                         |
| `awake`  | `{ nft, agentId, wallet, hash, error }` |
| `named`  | `{ nft, name, address }`                |
| `failed` | `{ error }`                             |
| `shared` | `{ nft, way }`                          |

### Sharing it

An NFT that is awake has a share button. It makes a picture of the card in the pack's colours, and the visitor posts it on X,
copies it, saves it or sends it. `appearance.share` says what it says:

```ts
button.appearance = {
  share: {
    post: "{{#if name}}Meet {{name}}, my {{collection}}.{{else}}My {{nft}} just woke up.{{/if}}",
    link: "https://example.com/agents/{{agent}}",
    via: "example",
    hashtags: ["awakened"],
    picture: { shape: "square", title: "Hi, I'm {{title}}.", image: "/share.webp" }
  }
}
```

Texts are templates, written like Handlebars: values, `{{#if}}`, `{{#unless}}` and `{{else}}`. [Share.ts](src/Share.ts) lists
the values. With several texts in `post`, each NFT gets one of them. `isOn: false` leaves the button out.

X takes no picture from a link. So the picture is on the clipboard when the post opens, and the visitor pastes it.

### Your own elements at the end

What you put in the element with `slot="awake"` shows under the buttons once an NFT is awake. It is still your page's: your
styles and your listeners apply. The card moves up to make room, for up to a third of the window.

```html
<awakened-button>
  <a slot="awake" href="/agents">See all agents</a>
</awakened-button>
```

### Without the SDK

Every action can be your own: `awaken`, `name` and `status` in `actions` win over what `config` does. Without a `config` the
widget sends nothing by itself.

## How it looks

`appearance` starts from one of 16 presets and lets you change every part. What you set wins over the preset.

`style` is what the NFT wakes up from:

| `style`               | The visitor                                                    | Its own settings |
| --------------------- | -------------------------------------------------------------- | ---------------- |
| `"card"`, the default | Tears a sealed pack open. The NFT rises out of it as a card    | `print`, `card`  |
| `"egg"`               | Cracks an egg with three taps. The character hatches out of it | `egg`            |
| `"ice"`               | Rubs the frost off a block of ice. The NFT wakes up inside     | `ice`            |

Colours, eyes, light and sounds work with all of them. Patterns and materials are for the card and the egg.

Ice suits every NFT: it shows the whole picture, whatever is on it.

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

```ts
button.appearance = { style: "egg", preset: "auto", egg: { paper: "#fffaf0", inside: "#efe4d2" } }
```

```ts
button.appearance = { style: "ice", ice: { type: "tinted", shape: "chunk", frost: 0.8, crystals: "stars" } }
```

The character is cut out of the NFT's picture in the browser. That works when it stands in front of a plain or a softly shaded
background, as in most collections of characters. Any other picture stays whole: a card shows all of it, and an egg has it in an oval
frame. For those you can give a picture of your own, clear around the character: `cutout: "/cutouts/7.webp"`.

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
| `awakened({ url })`         | Any NFT on Ethereum, Base and Robinhood Chain                      | [Our Worker]   |
| `fromPromise({ id, list })` | What your own API answers. `make` is the same for an Effect `list` | Your API       |

The colours and the character come from the NFT's picture, so the picture's server has to let other sites read it. OpenSea's does. Alchemy's
often does not, and then the widget tries the original link, which can be slow, and draws the token's number when that fails too.
`awakened` has neither problem: its server sends the picture itself when nobody else lets the page read it.

[Our Worker]: https://github.com/thenamespace/awakened-kit/tree/main/apps/worker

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
