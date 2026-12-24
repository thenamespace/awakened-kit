/**
 * @title Signing as the agent
 *
 * The holder signs for the NFT's wallet, for a login or an order. Applications check
 * it like the signature of any smart account (ERC-1271, or ERC-6492 before the
 * wallet exists).
 */
import { type Awakened, type Nft, NftWallet } from "@awakened-fun/sdk"
import { hashMessage } from "viem"

export const program = async (awakened: Awakened.Awakened, nft: Nft.Nft) => {
  // Your server makes a new code for each login and takes it once, or whoever sees the
  // signature can log in with it too.
  const message = "Log in to example.com with the code 8f3a1c"

  // Free, and it needs no transaction. Use `NftWallet.signTypedData` for EIP-712.
  const signature = await NftWallet.signMessage(awakened, { nft, message })

  // The other side. It stops being valid when the NFT gets another holder.
  return await NftWallet.isValidSignature(awakened, { nft, hash: hashMessage(message), signature })
}
