# @awakened/sdk

Turn an NFT you already own into an onchain agent

## Install

```sh
pnpm add @awakened/sdk effect viem
```

`effect` and `viem` are peer dependencies: install them next to `@awakened/sdk`.

## Usage

The SDK is in development. Today it checks and normalizes references to NFTs:

```ts
import { Nft } from "@awakened/sdk"
import { Result } from "effect"

const nft = Nft.make({
  chainId: 1,
  address: "0xbc4ca0eda7647a8ab7c2061c2e118a18a936f13d",
  tokenId: 2222n
})

if (Result.isSuccess(nft)) {
  console.log(nft.success.address) // 0xBC4CA0EdA7647A8aB7C2061c2E118A18a936f13D
}
```

## License

[Apache-2.0](./LICENSE)
