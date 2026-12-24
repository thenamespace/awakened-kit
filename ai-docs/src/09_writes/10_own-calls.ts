/**
 * @title Sending your own contract calls with the SDK's
 *
 * Turn calls you encoded into a write, so they share a transaction with other writes.
 */
import { type Awakened, type Nft, NftWallet, Write } from "@awakened-fun/sdk"
import { type Address, encodeFunctionData, erc20Abi } from "viem"

const usdc = "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48"

export const program = async (awakened: Awakened.Awakened, nft: Nft.Nft, shop: Address) => {
  const allow = Write.fromCalls({
    // Names the write in errors, plans and traces.
    operation: "Shop.allow",
    description: "Let the shop take up to 5 USDC",
    chainId: nft.chainId,
    calls: [{
      to: usdc,
      data: encodeFunctionData({ abi: erc20Abi, functionName: "approve", args: [shop, 5_000_000n] })
    }]
  })

  const { hash } = await Write.send(awakened, [NftWallet.create({ nft }), allow], {
    // Drives a progress list: waiting, submitted, confirmed or failed, for each step.
    onStep: ({ status, step }) => console.log(step.description, status)
  })

  return hash
}
