# Widget playground

Every setting of [`@awakened-fun/widget`](../../packages/widget/README.md), live. Nothing here sends a transaction: a
pretend wallet and a pretend server answer.

```sh
pnpm --filter @awakened-fun/demo dev
```

| Page      | What it is for                                                          |
| --------- | ----------------------------------------------------------------------- |
| Studio    | Change anything about one NFT, or about all of them, and see every step |
| On a site | The button on a website, as a visitor meets it                          |

In the studio:

- **This NFT** gives one NFT a look of its own, and **Every NFT** changes the rest. **Get the code** has both.
- **The visitor has** shows how it looks with one NFT, and with many to choose from.
- **Auto** designs looks from the picture, and learns from which of two you like better.

There is one NFT of each of 24 well-known collections. Their pictures belong to their owners, so
[popular.ts](src/nfts/popular.ts) only links to them. **Yours** takes any picture, or the NFTs of a wallet or an address. For
more than four collections, copy `.env.example` to `.env.local` and put an Alchemy key in it.

The controls in `src/ui` are [Base UI](https://base-ui.com) styled with Tailwind, in the way of shadcn/ui.
