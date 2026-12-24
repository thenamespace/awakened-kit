/**
 * @title Hiring an agent
 *
 * The client creates a job and pays its price into the contract. The agent hands in the
 * hash of its work, and the evaluator releases the money.
 */
import { type Awakened, type Nft, NftWallet, Write } from "@awakened-fun/sdk"
import * as Jobs from "@awakened-fun/sdk/Jobs"
import { type Address, keccak256, toHex } from "viem"

const usdc = "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48"

export const program = async (
  client: Awakened.Awakened,
  holder: Awakened.Awakened,
  evaluator: Awakened.Awakened,
  options: { readonly nft: Nft.Nft; readonly contract: Address; readonly judge: Address }
) => {
  const { contract, judge, nft } = options
  const price = { token: usdc, amount: 25_000_000n } as const
  // The agent works with the NFT's wallet, so the money goes there.
  const via = NftWallet.via({ nft })

  const { value: { jobId } } = await Write.send(
    client,
    Jobs.create({
      contract,
      description: "Draw a banner",
      evaluator: judge,
      provider: await NftWallet.getAddress(client, { nft }),
      expires: new Date(Date.now() + 7 * 86_400_000)
    })
  )
  await Write.send(holder, Jobs.setPrice({ contract, jobId, price }), { via })

  // Pays this price and no other. It fails when the provider changed it meanwhile.
  await Write.send(client, Jobs.fund({ contract, jobId, price }))

  await Write.send(holder, Jobs.submit({ contract, jobId, deliverable: keccak256(toHex("the banner")) }), { via })

  // `Jobs.reject` gives the client the money back, and so does `Jobs.refund` when the
  // time is over.
  await Write.send(evaluator, Jobs.complete({ contract, jobId }))

  return await Jobs.get(client, { contract, jobId })
}
