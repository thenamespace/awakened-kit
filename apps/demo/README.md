# Awakened Studio

Every setting of [`@awakened-fun/widget`](../../packages/widget/README.md), live. The studio and the site send
nothing: a pretend wallet and a pretend server answer. **Testnet** and **Dashboard** use the SDK and
send real transactions.

```sh
pnpm --filter @awakened-fun/demo dev   # http://localhost:3000
```

| Page      | What it is for                                                          |
| --------- | ----------------------------------------------------------------------- |
| Studio    | Change anything about one NFT, or about all of them, and see every step |
| On a site | The button on a website, as a visitor meets it                          |
| Testnet   | Mint a test NFT and wake it with your own wallet, on Sepolia            |
| Dashboard | Your own NFTs on Ethereum, Base and Robinhood Chain. It costs real gas  |

In the studio:

- **This NFT** gives one NFT a look of its own, and **Every NFT** changes the rest. **Get the code** has both.
- **The visitor has** shows how it looks with one NFT, and with many to choose from.
- **Wallet** makes the pretend wallet say no, take long or fail.
- **Auto** designs looks from the picture, and learns from which of two you like better.

There is one NFT of each of 24 well-known collections. Their pictures belong to their owners, so
[popular.ts](src/nfts/popular.ts) only links to them. **Yours** takes any picture, or the NFTs of a wallet or an address. For
more than four collections it needs an Alchemy key.

**Dashboard** wakes an NFT for good, with real money, so try **Testnet** first. It uses the look you made for every NFT in the
studio. It gives no names, because it has no real name server.

**Testnet** needs a browser wallet with a little Sepolia ETH. The agent it registers stays there for good. Its name server
is a pretend one that keeps the names in your browser. Set `VITE_SEPOLIA_RPC_URL` to use an RPC of your own, or a local fork.

## Keys

Copy `.env.example` to `.env.local` and put your Alchemy and OpenSea keys in it. It is a
[TanStack Start](https://tanstack.com/start) app: its server adds the keys to the requests ([src/server](src/server)), and the page
only learns that there is one. OpenSea finds the NFTs of the dashboard. Alchemy reads the chains, and finds the NFTs behind
**Yours**. Without them the pages use public RPCs, and find the NFTs of four collections only.

The routes under `/api` answer this site's own pages only, for reads on three networks. A script can still pretend to be the
page, so limit requests to `/api/*` in your host's firewall, and set a spending limit at Alchemy.

## Deploy to Vercel

1. Import the repository, and set **Root Directory** to `apps/demo`. The framework is TanStack Start.
2. Add the environment variables `ALCHEMY_API_KEY`, `OPENSEA_API_KEY` and `ENABLE_EXPERIMENTAL_COREPACK=1`, which makes Vercel use
   the pnpm version of this repository.
3. Deploy. A new value of a variable needs another deployment.

Links in the page's head, the sitemap and the pictures for social sites use the production domain. Set `SITE_URL` to use another.

It runs anywhere else too: [Nitro](https://nitro.build) builds for the host it finds itself on, or a Node server that
`pnpm --filter @awakened-fun/demo start` runs.

## Search engines and shared links

[pages.ts](src/seo/pages.ts) has the title, the description and the picture of each page, and [headOf.ts](src/seo/headOf.ts) makes
the tags from them. The server draws the header and the description, and the browser the rest: 3D and wallets need one.
The pictures in `public/og` show NFTs of
well-known collections, and the art belongs to their owners.

The controls in `src/ui` are [Base UI](https://base-ui.com) styled with Tailwind, in the way of shadcn/ui.
