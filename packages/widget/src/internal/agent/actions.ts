/** What the SDK does for the steps, as the site's config asks for it. */
import type * as Actions from "../../Actions.ts"
import type { Config } from "../../Config.ts"
import { idOf } from "../look/look.ts"
import { awaken } from "./awaken.ts"
import { giveName } from "./name.ts"
import { namingOf } from "./naming.ts"
import { statusOf } from "./status.ts"

interface Sending {
  readonly answer: Promise<Actions.Awakened | "cancelled">
  progress: Actions.Progress
  tell: (progress: Actions.Progress) => void
}

/** @internal */
export const actionsOf = (config: Config): Actions.Actions => {
  const { client } = config
  const naming = namingOf(config)
  const sending = new Map<string, Sending>()
  const agentIds = new Map<string, bigint>()

  return {
    awaken: (nft, { onProgress }) => {
      const id = idOf(nft)
      // Somebody stopped waiting and asks again, while the wallet still has the first request. A second one could wake it twice.
      const going = sending.get(id)
      if (going !== undefined) {
        going.tell = onProgress
        onProgress(going.progress)

        return going.answer
      }
      const answer = awaken(config, nft, (progress) => {
        next.progress = progress
        next.tell(progress)
      }).then((woken) => {
        if (woken !== "cancelled" && woken.agentId) agentIds.set(id, BigInt(woken.agentId))

        return woken
      }).finally(() => sending.delete(id))
      const next: Sending = { answer, progress: "confirm", tell: onProgress }
      sending.set(id, next)

      return answer
    },
    name: naming === undefined
      ? undefined
      : (nft, name) => giveName(client, naming, nft, { name, agentId: agentIds.get(idOf(nft)) }),
    status: (nfts, { account }) => statusOf(client, naming, nfts, account)
  }
}
