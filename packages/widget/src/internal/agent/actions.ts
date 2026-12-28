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

/** Only `lazily.ts` loads this. It leaves `name` out on a site that gives none. @internal */
export const actionsOf = (
  config: Config
): { readonly [K in "awaken" | "name" | "status"]: NonNullable<Actions.Actions[K]> } => {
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
    name: async (nft, name) =>
      naming === undefined ? "refused" : giveName(client, naming, nft, { name, agentId: agentIds.get(idOf(nft)) }),
    status: (nfts, { account }) => statusOf(client, naming, nfts, account)
  }
}
