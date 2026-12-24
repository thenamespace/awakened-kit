import type * as Awakened from "@awakened-fun/sdk/Awakened"
import * as AwakenedError from "@awakened-fun/sdk/AwakenedError"
import type * as Plan from "@awakened-fun/sdk/Plan"
import * as Write from "@awakened-fun/sdk/Write"
import { toHex } from "viem"

import type { OwnedNft } from "../../OwnedNft.ts"

/** The chain refused it, so it can be sent again. After any other failure it may still land. */
const refusals: ReadonlyArray<string> = ["TransactionReverted", "SafeExecutionFailed"]

const isRefused = (error: unknown): boolean =>
  AwakenedError.isAwakenedError(error) && refusals.includes(error.reason._tag)

/** Whether a plan registers the NFT, and its registration went out. */
const hasSent = (
  { bundles, plan: { steps }, references, safeTransactions = {}, submitted }: Plan.Progress,
  adapter: string | undefined,
  { address, tokenId }: OwnedNft
): boolean => {
  // A registration names the NFT, as a contract reads it.
  const names = [address.slice(2).toLowerCase(), toHex(tokenId, { size: 32 }).slice(2)]
  const step = steps.find(({ calls }) =>
    calls.some(({ data, to }) =>
      to.toLowerCase() === adapter && names.every((name) => data.toLowerCase().includes(name))
    )
  )

  return step !== undefined && [submitted, bundles, references, safeTransactions].some((sent) => step.id in sent)
}

/**
 * Finishes a registration that was sent and not seen to land: the network was slow, or the page was closed. Sending it again could give the
 * NFT a second agent, and nobody can remove one. Answers whether there was one.
 *
 * @internal
 */
export const finish = async (
  client: Awakened.Awakened,
  nft: OwnedNft,
  options: Write.resume.Options
): Promise<boolean> => {
  const adapter = client.deployments[nft.chainId]?.contracts.adapter.toLowerCase()
  const all = await Write.listProgress(client, { account: client.account })
  const progress = all.find((one) => one.status !== "completed" && hasSent(one, adapter, nft))
  if (progress === undefined) return false
  try {
    await Write.resume(client, progress, options)
  } catch (error) {
    if (!isRefused(error)) throw error
  }

  return true
}
