import * as Agent from "@awakened-fun/sdk/Agent"
import type * as Awakened from "@awakened-fun/sdk/Awakened"
import * as Name from "@awakened-fun/sdk/Name"
import { isAddress } from "viem"

import type * as Actions from "../../Actions.ts"
import type { Naming } from "../../Feature.ts"
import type { OwnedNft } from "../../OwnedNft.ts"
import { idOf } from "../look/look.ts"

/** An account with more agents than these pages hold has the rest marked once somebody picks them. */
const maxPages = 5

/** The NFTs among these that have an agent. One search answers for a whole list, where asking for each would take hundreds of requests. */
const findAwake = async (
  client: Awakened.Awakened,
  nfts: ReadonlyArray<OwnedNft>,
  account: string | null
): Promise<ReadonlyArray<OwnedNft>> => {
  if (nfts.length === 1) return nfts
  if (account === null || !isAddress(account)) return []
  const chains = [...new Set(nfts.map(({ chainId }) => chainId))]
  const awake = new Set<string>()
  let cursor: string | undefined
  for (let page = 0; page < maxPages; page++) {
    const found = await Agent.find(client, { holder: account, chains, limit: 100, cursor })
    for (const { nft } of found.items) awake.add(idOf(nft))
    if (found.cursor === null) break
    cursor = found.cursor
  }

  return nfts.filter((nft) => awake.has(idOf(nft)))
}

/** What an NFT with an agent has. `null` for one without. @internal */
export const factsOf = async (
  client: Awakened.Awakened,
  naming: Naming | undefined,
  { ensName, identity, nft, wallet }: Agent.Agent
): Promise<Actions.Awakened | null> => {
  if (identity === null) return null
  const { agentId } = identity
  // A name server that is down must not make it look asleep.
  const issued = naming === undefined
    ? null
    : await Name.get(client, { nft, issuer: naming.issuer, agentId }).catch(() => null)

  return {
    agentId: `${agentId}`,
    wallet: wallet?.isCreated === true ? wallet.address : null,
    name: issued?.name ?? ensName
  }
}

/** What the NFTs have already: `null` for one that is asleep. @internal */
export const statusOf = async (
  client: Awakened.Awakened,
  naming: Naming | undefined,
  nfts: ReadonlyArray<OwnedNft>,
  account: string | null
): Promise<ReadonlyArray<Actions.Awakened | null>> => {
  const awake = await findAwake(client, nfts, account)
  const answers = await Agent.getMany(client, { nfts: awake })
  const known = new Map<string, Actions.Awakened | null>()
  await Promise.all(answers.map(async ({ agent, error }, i) => {
    const nft = awake[i]
    if (nft === undefined) return
    // The search said that it is awake, so one of a list can do without its facts.
    if (agent !== null) known.set(idOf(nft), await factsOf(client, naming, agent))
    else if (nfts.length > 1) known.set(idOf(nft), {})
    else throw error
  }))

  return nfts.map((nft) => known.get(idOf(nft)) ?? null)
}
