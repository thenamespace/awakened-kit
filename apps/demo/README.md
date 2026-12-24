# Widget playground

Every setting of [`@awakened-fun/widget`](../../packages/widget/README.md), live. The studio and the site send
nothing: a pretend wallet and a pretend server answer. **Testnet** and **Dashboard** use the SDK and
send real transactions.

```sh
pnpm --filter @awakened-fun/demo dev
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

Copy `.env.example` to `.env.local` and put your Alchemy and OpenSea keys in it. The dev server and `vite preview` add them to
the requests ([proxy.ts](proxy.ts)), so they are never in the page. Without them the pages use public RPCs, and find the NFTs of
four collections only.

## Deploy

`pnpm --filter @awakened-fun/demo build` writes plain files to `apps/demo/dist`, for any static host. Have the host answer every
path without a file with `index.html`.

Build it without keys, and it works as it is. A build made with keys expects `/api/rpc`, `/api/alchemy` and `/api/opensea` on its
host, so put a proxy like [proxy.ts](proxy.ts) there first, with a limit on how much each visitor can ask.

The controls in `src/ui` are [Base UI](https://base-ui.com) styled with Tailwind, in the way of shadcn/ui.
