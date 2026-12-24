import * as Agent from "@awakened-fun/sdk/Agent"
import type * as Awakened from "@awakened-fun/sdk/Awakened"
import * as AwakenedError from "@awakened-fun/sdk/AwakenedError"
import * as Identity from "@awakened-fun/sdk/Identity"
import * as NftWallet from "@awakened-fun/sdk/NftWallet"
import * as Write from "@awakened-fun/sdk/Write"

import type * as Actions from "../../Actions.ts"
import type { Config } from "../../Config.ts"
import type { OwnedNft } from "../../OwnedNft.ts"
import { fileOf } from "./file.ts"
import { namingOf } from "./naming.ts"
import { factsOf } from "./status.ts"
import { finish } from "./unfinished.ts"

/** @internal */
export const isRejected = (error: unknown): boolean =>
  AwakenedError.isAwakenedError(error) && error.reason._tag === "UserRejected"

/** Says whose turn it is while the parts go out, one by one or all at once. */
const turns = (parts: number, onProgress: (progress: Actions.Progress) => void) => {
  const sent = new Set<string>()
  const landed = new Set<string>()

  return ({ status, step }: Write.Write.Event): void => {
    if (status === "awaiting-signatures") onProgress("owners")
    if (status === "submitted") {
      sent.add(step.id)
      onProgress("sent")
    }
    if (status !== "confirmed") return
    landed.add(step.id)
    if (landed.size === sent.size && landed.size < parts) onProgress("next")
  }
}

/** The wallet's address, once the wallet exists. */
const walletOf = async (client: Awakened.Awakened, nft: OwnedNft, { wallet }: Agent.Agent): Promise<string | null> => {
  if (wallet === null) return null
  // It is awake by now. Not knowing this must not look like it is not.
  const isCreated = wallet.isCreated || await NftWallet.isCreated(client, { nft }).catch(() => false)

  return isCreated ? wallet.address : null
}

/**
 * Registers the agent, with everything the site's features add, in as few approvals as the wallet needs.
 *
 * @internal
 */
export const awaken = async (
  config: Config,
  nft: OwnedNft,
  onProgress: (progress: Actions.Progress) => void
): Promise<Actions.Awakened | "cancelled"> => {
  const { client, features = [], upload } = config
  const agent = await Agent.get(client, { nft })
  // It has one, from here or from another app.
  const known = await factsOf(client, namingOf(config), agent)
  if (known !== null) return known

  let hasSent = false
  const follow = (parts: number) => {
    const tell = turns(parts, onProgress)

    return (event: Write.Write.Event): void => {
      hasSent ||= event.status === "submitted" || event.status === "confirmed"
      tell(event)
    }
  }
  try {
    if (await finish(client, nft, { onStep: follow(1) })) {
      const woken = await factsOf(client, namingOf(config), await Agent.get(client, { nft }))
      if (woken !== null) return woken
    }
    const plan = await Write.prepare(client, [
      Identity.register({ nft, file: fileOf(nft, config), upload }),
      ...features.flatMap((feature) => feature.writes?.(nft, agent) ?? [])
    ])
    const { hash, value: [registered] } = await Write.send(client, plan, { onStep: follow(plan.steps.length) })

    return { agentId: `${registered.agentId}`, wallet: await walletOf(client, nft, agent), hash }
  } catch (error) {
    // The registration goes out first. Once it is there the NFT is awake, whatever became of the rest.
    const identity = hasSent ? await Identity.get(client, { nft }).catch(() => null) : null
    if (identity !== null) {
      return { agentId: `${identity.agentId}`, wallet: await walletOf(client, nft, agent), error }
    }
    if (isRejected(error)) return "cancelled"
    throw error
  }
}
