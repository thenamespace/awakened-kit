import type { OwnedNft } from "@awakened-fun/widget"

/**
 * One NFT of each of 24 well-known collections on Ethereum: the collection, the name, the contract, the token and its picture. The
 * pictures belong to their owners, so only links are kept here. They lead to OpenSea's servers, which let other sites read them.
 */
const known = [
  [
    "Bored Ape Yacht Club",
    null,
    "0xBC4CA0EdA7647A8aB7C2061c2E118A18a936f13D",
    8817,
    "i2c.seadn.io/ethereum/0xbc4ca0eda7647a8ab7c2061c2e118a18a936f13d/f933d1c6cd84baebeeb1d3aec73996/0bf933d1c6cd84baebeeb1d3aec73996.png"
  ],
  [
    "Pudgy Penguins",
    "Pudgy Penguin #6529",
    "0xBd3531dA5CF5857e7CfAA92426877b022e612cf8",
    6529,
    "i2c.seadn.io/ethereum/0xbd3531da5cf5857e7cfaa92426877b022e612cf8/668698392a9de1cc9297c19f4f48091c.png"
  ],
  [
    "Azuki",
    "Azuki #40",
    "0xED5AF388653567Af2F388E6224dC7C4b3241C544",
    40,
    "i2c.seadn.io/base/0x13700df6391c3bcc95286ab8182bdb57cc1be826/a24dfff5a514a785ffa6c85f0d875b/93a24dfff5a514a785ffa6c85f0d875b.png"
  ],
  [
    "CryptoPunks",
    "CryptoPunk #7804",
    "0xb47e3cd837dDF8e4c57F05d70Ab865de6e193BBB",
    7804,
    "i2c.seadn.io/ethereum/0xb47e3cd837ddf8e4c57f05d70ab865de6e193bbb/e8ea0f7379df7d9f623b8211697301/5ce8ea0f7379df7d9f623b8211697301.png"
  ],
  [
    "Doodles",
    "Doodle #6914",
    "0x8a90CAb2b38dba80c64b7734e58Ee1dB38B8992e",
    6914,
    "i2c.seadn.io/ethereum/0x8a90cab2b38dba80c64b7734e58ee1db38b8992e/32d60c14ee6393483c6cc326c48f6b63.png"
  ],
  [
    "Moonbirds",
    "Moonbirds #2642",
    "0x23581767a106ae21c074b2276D25e5C3e136a68b",
    2642,
    "i2c.seadn.io/ethereum/0x23581767a106ae21c074b2276d25e5c3e136a68b/c8fc28ac9f8f63fb18f30b67c3b4ef/91c8fc28ac9f8f63fb18f30b67c3b4ef.png"
  ],
  [
    "Milady Maker",
    "Milady 7",
    "0x5Af0D9827E0c53E4799BB226655A1de152A425a5",
    7,
    "i2c.seadn.io/ethereum/0x5af0d9827e0c53e4799bb226655a1de152a425a5/7016ee96a7204ec431a580c250cf20/9c7016ee96a7204ec431a580c250cf20.png"
  ],
  [
    "Mutant Ape Yacht Club",
    null,
    "0x60E4d786628Fea6478F785A6d7e704777c86a7c6",
    30000,
    "i2c.seadn.io/ethereum/0x60e4d786628fea6478f785a6d7e704777c86a7c6/5814ba82e24576123fa2bc4277071f/b35814ba82e24576123fa2bc4277071f.png"
  ],
  [
    "Lil Pudgys",
    "Lil Pudgy #8888",
    "0x524cAB2ec69124574082676e6F654a18df49A048",
    8888,
    "i2c.seadn.io/ethereum/0x524cab2ec69124574082676e6f654a18df49a048/f60a697f10dced9ce746e7d34bf6a3/def60a697f10dced9ce746e7d34bf6a3.png"
  ],
  [
    "Nouns",
    "Noun 1",
    "0x9C8fF314C9Bc7F6e59A9d9225Fb22946427eDC03",
    1,
    "raw2.seadn.io/ethereum/0x9c8ff314c9bc7f6e59a9d9225fb22946427edc03/6885a6e02d8d022c3a6e6aa24caf84/676885a6e02d8d022c3a6e6aa24caf84.svg"
  ],
  [
    "CLONE X",
    "CloneX #6849",
    "0x49cF6f5d44E70224e2E23fDcdd2C053F30aDA28B",
    4594,
    "i2c.seadn.io/ethereum/0x49cf6f5d44e70224e2e23fdcdd2c053f30ada28b/7859d3c3cc99b58aa112255d133408/157859d3c3cc99b58aa112255d133408.png"
  ],
  [
    "Cool Cats",
    "Cool Cat #3330",
    "0x1A92f7381B9F03921564a437210bB9396471050C",
    3330,
    "i2c.seadn.io/ethereum/0x1a92f7381b9f03921564a437210bb9396471050c/c3af547bf9c7cfff8eb0be5303623cb7.png"
  ],
  [
    "BEANZ",
    "Bean #1234",
    "0x306b1ea3ecdf94aB739F1910bbda052Ed4A9f949",
    1234,
    "i2c.seadn.io/ethereum/0x306b1ea3ecdf94ab739f1910bbda052ed4a9f949/232ecaef6dbc2cbd2d88120449a5eb14.png"
  ],
  [
    "DeGods",
    "DeGod #4925",
    "0x8821BeE2ba0dF28761AffF119D66390D594CD280",
    4924,
    "i2c.seadn.io/ethereum/0x8821bee2ba0df28761afff119d66390d594cd280/ec2dea1f1748bd6ad88914fd5dd47781.png"
  ],
  [
    "Meebits",
    "Meebit #10761",
    "0x7Bd29408f11D2bFC23c34f18275bBf23bB716Bc7",
    10761,
    "i2c.seadn.io/ethereum/0x7bd29408f11d2bfc23c34f18275bbf23bb716bc7/09407b273ddef41dfee0f6ec3618ed/3d09407b273ddef41dfee0f6ec3618ed.png"
  ],
  [
    "mfers",
    "mfer #3626",
    "0x79FCDEF22feeD20eDDacbB2587640e45491b757f",
    3626,
    "i2c.seadn.io/ethereum/0x79fcdef22feed20eddacbb2587640e45491b757f/50d4f47d787b12fd3866bfa3e11f0c48.png"
  ],
  [
    "World of Women",
    "WoW #5672",
    "0xe785E82358879F061BC3dcAC6f0444462D4b5330",
    5672,
    "i2c.seadn.io/ethereum/0xe785e82358879f061bc3dcac6f0444462d4b5330/bf8d9ee9d43bdf4bf2a78ca4a19677d4.png"
  ],
  [
    "CyberKongz",
    "CyberKong #900",
    "0x57a204AA1042f6E66DD7730813f4024114d74f37",
    900,
    "i2c.seadn.io/ethereum/0x57a204aa1042f6e66dd7730813f4024114d74f37/713af0f537eaa1e0bd9a4860d87d12/00713af0f537eaa1e0bd9a4860d87d12.png"
  ],
  [
    "Deadfellaz",
    "DeadFellaz #1000",
    "0x2acAb3DEa77832C09420663b0E1cB386031bA17B",
    1000,
    "i2c.seadn.io/ethereum/0x2acab3dea77832c09420663b0e1cb386031ba17b/42551dc68282c57b0d973d94f71877/1842551dc68282c57b0d973d94f71877.png"
  ],
  [
    "Fidenza",
    "Fidenza #313",
    "0xa7d8d9ef8D8Ce8992Df33D8b8CF4Aebabd5bD270",
    78000313,
    "i2c.seadn.io/ethereum/0xa7d8d9ef8d8ce8992df33d8b8cf4aebabd5bd270/c57a11d30748a257b8580885cbbaac/29c57a11d30748a257b8580885cbbaac.png"
  ],
  [
    "Chromie Squiggle",
    "Chromie Squiggle #4697",
    "0x059EDD72Cd353dF5106D2B9cC5ab83a52287aC3a",
    4697,
    "i2c.seadn.io/ethereum/0x059edd72cd353df5106d2b9cc5ab83a52287ac3a/53cf8a35094e8cc05aef1965e677f0/f453cf8a35094e8cc05aef1965e677f0.png"
  ],
  [
    "Memeland Potatoz",
    "Potatoz #1000",
    "0x39ee2c7b3cb80254225884ca001F57118C8f21B6",
    1000,
    "i2c.seadn.io/ethereum/0x39ee2c7b3cb80254225884ca001f57118c8f21b6/2d9e7d042ff5f393f9491e31f052d9/902d9e7d042ff5f393f9491e31f052d9.gif"
  ],
  [
    "Forgotten Runes Wizards",
    "Sacred Key Master",
    "0x521f9C7505005CFA19A8E5786a9c3c9c9F5e6f42",
    777,
    "i2c.seadn.io/ethereum/0x521f9c7505005cfa19a8e5786a9c3c9c9f5e6f42/c9f9ef32b992480e35b0497af447fd/84c9f9ef32b992480e35b0497af447fd.png"
  ],
  [
    "Sproto Gremlins",
    "Sproto Gremlin #1000",
    "0xEeCa64ea9fCf99A22806Cd99b3d29cf6e8D54925",
    1000,
    "i2c.seadn.io/base/0x1738a09b47fd2bfcb3d97d464c06da681a449293/dc05764077b2b486fcb91077ff22d7/56dc05764077b2b486fcb91077ff22d7.png"
  ]
] as const

/** The servers can make a picture smaller, but not a drawing. */
const pictureOf = (link: string, width: number): string =>
  link.endsWith(".svg") ? `https://${link}` : `https://${link}?w=${width}`

export const popular: ReadonlyArray<OwnedNft.OwnedNft> = known.map(([collection, name, address, tokenId, link]) => ({
  chainId: 1,
  address,
  tokenId: BigInt(tokenId),
  standard: "erc721",
  amount: 1n,
  name,
  description: null,
  image: { url: pictureOf(link, 1000), thumbnailUrl: pictureOf(link, 250), originalUrl: null, contentType: null },
  traits: [],
  collection: { name: collection, symbol: null, imageUrl: null },
  tokenUri: null,
  isSpam: false
}))
