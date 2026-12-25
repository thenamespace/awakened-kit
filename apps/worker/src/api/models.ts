/** What the API answers. Whoever made an NFT chose its texts and links: a page shows them as text and as images, never as HTML. */
import * as Schema from "effect/Schema"

export const Nft = Schema.Struct({
  chainId: Schema.Int,
  address: Schema.String,
  /** In decimal digits, because it can be larger than a number in JSON. */
  tokenId: Schema.String
})

/** How an NFT looks now, which can differ from what its agent's file says. */
export const Display = Schema.Struct({
  name: Schema.NullOr(Schema.String),
  description: Schema.NullOr(Schema.String),
  image: Schema.NullOr(Schema.String),
  thumbnail: Schema.NullOr(Schema.String),
  traits: Schema.Array(
    Schema.Struct({
      name: Schema.NullOr(Schema.String),
      value: Schema.Union([Schema.String, Schema.Finite, Schema.Boolean])
    })
  ),
  /** It looks like its collection has not revealed it yet. */
  isUnrevealed: Schema.Boolean
})
export type Display = typeof Display["Type"]

const Standard = Schema.NullOr(Schema.Literals(["erc721", "erc1155", "erc6909"]))

/** What the agent's file says. Its picture is the one of the day it was woken, unless the holder changed it. */
const Profile = Schema.NullOr(
  Schema.Struct({
    name: Schema.NullOr(Schema.String),
    description: Schema.NullOr(Schema.String),
    image: Schema.NullOr(Schema.String)
  })
)

const shown = {
  nft: Nft,
  standard: Standard,
  /** `null` when nothing could say how it looks. */
  display: Schema.NullOr(Display),
  /** OpenSea asks for a link back from the NFTs a page shows. */
  openSeaUrl: Schema.String
}

export const AwakeNft = Schema.Struct({
  ...shown,
  /** `null` for a token that many can hold. */
  holder: Schema.NullOr(Schema.String),
  agentId: Schema.String,
  /** Names the link between the NFT and its agent (ERC-8217). */
  ubid: Schema.String,
  profile: Profile
})

export const Portfolio = Schema.Struct({
  items: Schema.Array(AwakeNft),
  /** For the next page. `null` on the last one: a page can be short, or empty, before it. */
  cursor: Schema.NullOr(Schema.String)
})

/** In US dollars, for everything the wallet holds. */
export const Value = Schema.Struct({ total: Schema.Finite, nfts: Schema.Finite, tokens: Schema.Finite })

export const OneAgent = Schema.Struct({
  ...shown,
  holder: Schema.NullOr(Schema.String),
  /** `null` when the NFT is not awake. */
  agent: Schema.NullOr(
    Schema.Struct({
      agentId: Schema.String,
      ubid: Schema.String,
      fileUrl: Schema.String,
      profile: Profile,
      paymentAddress: Schema.NullOr(Schema.String),
      ensName: Schema.NullOr(Schema.String)
    })
  ),
  /** The NFT's own wallet (ERC-6551). `null` for a token that many can hold. */
  wallet: Schema.NullOr(Schema.Struct({ address: Schema.String, isCreated: Schema.Boolean }))
})

export const Holdings = Schema.Struct({
  /** The NFT's own wallet, on its chain. */
  wallet: Schema.NullOr(Schema.String),
  /** What it holds, the most valuable first. */
  tokens: Schema.Array(
    Schema.Struct({
      /** `null` for the chain's own coin. */
      address: Schema.NullOr(Schema.String),
      name: Schema.NullOr(Schema.String),
      symbol: Schema.NullOr(Schema.String),
      logo: Schema.NullOr(Schema.String),
      decimals: Schema.NullOr(Schema.Int),
      /** In the token's smallest unit, in decimal digits. */
      amount: Schema.String,
      /** `null` without a known price, as most worthless and fake tokens are. */
      usd: Schema.NullOr(Schema.Finite)
    })
  ),
  cursor: Schema.NullOr(Schema.String)
})

export const Sleeping = Schema.Struct({
  items: Schema.Array(Schema.Struct({ ...shown, collection: Schema.NullOr(Schema.String) })),
  cursor: Schema.NullOr(Schema.String),
  /** Chains that did not answer. The cursor asks them again. */
  failedChains: Schema.Array(Schema.Int)
})
