import type * as Awakened from "@awakened-fun/sdk/Awakened"
import * as AwakenedError from "@awakened-fun/sdk/AwakenedError"
import * as Name from "@awakened-fun/sdk/Name"

import type * as Actions from "../../Actions.ts"
import type { Naming } from "../../Feature.ts"
import type { OwnedNft } from "../../OwnedNft.ts"
import { labelOf } from "../element/label.ts"

type Answer = Awaited<ReturnType<NonNullable<Actions.Actions["name"]>>>

/** What a refusal means to somebody who typed a name. */
const answers: Readonly<Record<string, Answer>> = {
  UserRejected: "cancelled",
  LabelTaken: "taken",
  InvalidName: "refused"
}

/** Has the site's issuer give the name. @internal */
export const giveName = async (
  client: Awakened.Awakened,
  { issuer, ...options }: Naming,
  nft: OwnedNft,
  { agentId, name }: { readonly name: string; readonly agentId: bigint | undefined }
): Promise<Answer> => {
  const label = labelOf(name)
  try {
    // Before anybody is asked to sign for it.
    const availability = await Name.check(client, { issuer, label })
    // It may be this NFT that has it: the answer got lost last time.
    const isTaken = availability === "taken" &&
      (await issuer.find(nft, { signal: new AbortController().signal })) !== `${label}.${issuer.parent}`
    if (isTaken || availability === "refused") return availability
    const issued = await Name.issue(client, { ...options, nft, issuer, label, agentId })

    return { address: issued.name }
  } catch (error) {
    const answer = AwakenedError.isAwakenedError(error) ? answers[error.reason._tag] : undefined
    if (answer !== undefined) return answer
    throw error
  }
}
