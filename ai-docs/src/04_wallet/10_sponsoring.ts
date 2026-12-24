/**
 * @title Paying the gas for your users
 *
 * Send any write from the NFT's wallet while your application pays (ERC-4337). The
 * holder signs and needs no ETH.
 */
import { type Awakened, type Nft, NftWallet, Write } from "@awakened-fun/sdk"
import { type Address, type Hash, stringify } from "viem"

const usdc = "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48"

export const program = async (awakened: Awakened.Awakened, nft: Nft.Nft, friend: Address) => {
  const via = NftWallet.sponsoredVia({
    nft,
    // Your server sends `operation` to `handleOps` on
    // `Deployments.ethereum.contracts.entryPoint`, with viem's `entryPoint06Abi`. It
    // decides what it pays for, so check there who asks and what the operation does.
    relay: async (operation) => {
      const response = await fetch("/api/sponsor", { method: "POST", body: stringify(operation) })
      if (!response.ok) throw new Error(`The sponsor answered ${response.status}`)
      const { hash }: { hash: Hash } = await response.json()

      return hash
    }
  })

  // For an ERC-4337 service, pass viem's `createBundlerClient({ transport, paymaster })`
  // as `bundler` instead of `relay`. Some refuse the wallets of NFTs, and the send
  // fails with `BundlerRefused` then.
  return await Write.send(awakened, NftWallet.transferToken({ nft, token: usdc, to: friend, amount: 5_000_000n }), {
    via
  })
}
