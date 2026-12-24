/**
 * @title Sending from the NFT's wallet
 *
 * Send native money, a token or another NFT out of the wallet, or make any other
 * call as the agent.
 */
import { type Awakened, type Nft, NftWallet, Write } from "@awakened-fun/sdk"
import type { Address } from "viem"

const usdc = "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48"

export const program = async (awakened: Awakened.Awakened, nft: Nft.Nft, friend: Address) => {
  const { native, tokens } = await NftWallet.getBalances(awakened, { nft, tokens: [usdc] })

  // A wallet nobody created yet is created first, in the same send.
  await Write.send(awakened, [
    // Amounts are in the smallest unit: wei here, and millionths of a USDC below.
    NftWallet.send({ nft, to: friend, value: native / 2n }),
    NftWallet.transferToken({ nft, token: usdc, to: friend, amount: tokens[0]?.amount ?? 0n })
  ])

  // Any write can come from the NFT's wallet, so that the agent is the sender.
  const ping = Write.fromCalls({ chainId: nft.chainId, calls: [{ to: friend, data: "0x" }] })

  return await Write.send(awakened, ping, { via: NftWallet.via({ nft }) })
}
