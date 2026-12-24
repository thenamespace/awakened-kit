/**
 * @title Locking the wallet and showing who can take from it
 *
 * A lock promises a buyer that the holder does not empty the wallet first. Nobody can
 * end it early, the holder neither.
 */
import { type Awakened, type Nft, NftWallet, Write } from "@awakened-fun/sdk"

export const program = async (awakened: Awakened.Awakened, nft: Nft.Nft) => {
  await Write.send(awakened, NftWallet.create({ nft }))

  // Read who may take what first. It reads the wallet's whole history, so behind a
  // public RPC `isComplete` is often `false`: there can be more than is listed then.
  const { allowances, isComplete } = await NftWallet.getExposure(awakened, { nft })

  await Write.send(awakened, NftWallet.lock({ nft, days: 7 }))

  return { until: await NftWallet.getLock(awakened, { nft }), allowances, isComplete }
}
