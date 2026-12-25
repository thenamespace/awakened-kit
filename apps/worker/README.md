# Portfolio API

A Cloudflare Worker that says which NFTs a wallet holds, which of them are awake, and how they look now. It also serves their pictures to
websites that draw on them. It covers Ethereum (`1`), Base (`8453`) and Robinhood Chain (`4663`). The SDK and the widget do not need it, and
the widget can use it: `NftSource.awakened({ url })`.

| Endpoint                                              | What it answers                                             | Kept for  |
| ----------------------------------------------------- | ----------------------------------------------------------- | --------- |
| `GET /v1/portfolio/:address`                          | The awakened NFTs of a wallet. `chainId`, `limit`, `cursor` | 1 minute  |
| `GET /v1/portfolio/:address/value`                    | What the whole wallet is worth in US dollars. Needs OpenSea | 5 minutes |
| `GET /v1/nfts/:address`                               | All its NFTs. `chainId`, `collections`, `cursor`            | 1 minute  |
| `GET /v1/sleeping/:address`                           | The same without those that have an agent                   | 1 minute  |
| `GET /v1/agents/:chainId/:contract/:tokenId`          | One NFT, its agent, its wallet and its ENS name             | 1 minute  |
| `GET /v1/agents/:chainId/:contract/:tokenId/holdings` | The tokens in the NFT's own wallet. `cursor`                | 1 minute  |
| `GET /v1/images/:chainId/:contract/:tokenId`          | The NFT's picture. `v`, `size` (`256` or `720`)             | 1 day     |

`collections` is up to 45 contracts with their chains: `1:0x…,8453:0x…`. Send it again with the `cursor`.

`/docs` has the reference, and `/openapi.json` describes it for tools. Errors are problem details (RFC 9457) and are never cached.

## How it works

- **Which NFTs are awake** comes from the SDK: Adapterscan lists them and the chain confirms each one. A new agent can take a few minutes
  to show up.
- **How an NFT looks** comes from OpenSea, then Alchemy, then the NFT's own metadata. Every request first asks the contracts where the
  metadata is now. A provider that read another link is behind, for example after a reveal, and its answer is not used.
- **The cache** (KV) keeps each NFT under its metadata link, so a reveal that changes the link shows at once. What is on IPFS is kept for a
  day, another link for an hour, and a placeholder on such a link for five minutes.
- **The pictures**: a website can draw on a picture only when its server allows it. OpenSea's does, Alchemy's never does, and most others do
  not. `display.image` and `display.thumbnail` are OpenSea's link where it works, and `/v1/images` here otherwise. That tries Alchemy's
  small copy, its full one and the NFT's own link, and sends the first that really is a picture of 10 MB at most.
- `v` in such a link names the picture, so a reveal has another link. Take the links from `display`: do not make them yourself.
- `display.originalImage` and `display.tokenUri` are the links of the NFT itself. Store these, never a link of this API.
- `display` is `null` when nothing could say how the NFT looks. The next answer can have it. Show `profile` until then.
- Whoever made an NFT chose its texts and links. Show them as text and as images, never as HTML. Anybody can send a token with any name to
  an agent's wallet: one without a price is worth nothing until proven.

## Run it

```sh
cp .dev.vars.example .dev.vars # then put your keys in it
pnpm --filter @awakened-fun/worker dev
```

| Setting           |          | What it is for                                                                          |
| ----------------- | -------- | --------------------------------------------------------------------------------------- |
| `ALCHEMY_API_KEY` | required | Reads the chains, and lists NFTs and tokens                                             |
| `OPENSEA_API_KEY` | optional | Fresher pictures and traits, and `value`                                                |
| `IPFS_GATEWAY`    | optional | An IPFS gateway of your own. Set one when there is no OpenSea key: the free one is slow |

## Deploy it

From this folder, with a Cloudflare account that has the Workers Paid plan:

```sh
pnpm exec wrangler login
pnpm run deploy # makes the Worker and its KV namespace
pnpm exec wrangler secret put ALCHEMY_API_KEY
pnpm exec wrangler secret put OPENSEA_API_KEY # optional
```

The API answers with errors until the first secret is there. Wrangler can write the new namespace's ID into `wrangler.jsonc`: commit it.

## Limits

- 60 answers and 600 pictures a minute for each visitor and Cloudflare location. Change it in `wrangler.jsonc`. What Cloudflare has cached
  does not count.
- Alchemy decides what is spam, and spam is always left out.
- A picture is not made smaller when only the NFT's own link works. The free IPFS gateway needs up to 15 seconds for a large one.
- OpenSea allows 120 requests a minute for a standard key. **Read its [API terms](https://opensea.io/tos) before you open this to the
  public with an OpenSea key**: they ask for attribution, and for permission before commercial use. Each NFT has its `openSeaUrl` for the
  link back.
- `value` is the whole wallet. OpenSea gives no value for a single NFT.
- Alchemy has no price for ether on Robinhood Chain, so `usd` is `null` there.
- A wallet with more than 1000 agents lists the oldest ones as asleep.
