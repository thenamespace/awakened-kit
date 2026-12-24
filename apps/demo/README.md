# Widget playground

Every setting of [`@awakened-fun/widget`](../../packages/widget/README.md), live. The studio and the site send
nothing: a pretend wallet and a pretend server answer. Only **For real** uses the SDK, on Sepolia.

```sh
pnpm --filter @awakened-fun/demo dev
```

| Page      | What it is for                                                          |
| --------- | ----------------------------------------------------------------------- |
| Studio    | Change anything about one NFT, or about all of them, and see every step |
| On a site | The button on a website, as a visitor meets it                          |
| For real  | Mint a test NFT and wake it with your own wallet, on Sepolia            |

In the studio:

- **This NFT** gives one NFT a look of its own, and **Every NFT** changes the rest. **Get the code** has both.
- **The visitor has** shows how it looks with one NFT, and with many to choose from.
- **Wallet** makes the pretend wallet say no, take long or fail.
- **Auto** designs looks from the picture, and learns from which of two you like better.

There is one NFT of each of 24 well-known collections. Their pictures belong to their owners, so
[popular.ts](src/nfts/popular.ts) only links to them. **Yours** takes any picture, or the NFTs of a wallet or an address. For
more than four collections, copy `.env.example` to `.env.local` and put an Alchemy key in it.

**For real** needs a browser wallet with a little Sepolia ETH. The agent it registers stays there for good. Its name server
is a pretend one that keeps the names in your browser. Set `VITE_SEPOLIA_RPC_URL` to use an RPC of your own, or a local fork.

The controls in `src/ui` are [Base UI](https://base-ui.com) styled with Tailwind, in the way of shadcn/ui.
