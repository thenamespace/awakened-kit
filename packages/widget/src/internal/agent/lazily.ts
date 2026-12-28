import type { Actions } from "../../Actions.ts"
import type { Config } from "../../Config.ts"
import type * as Sdk from "./actions.ts"
import { namingOf } from "./naming.ts"

type Made = ReturnType<typeof Sdk.actionsOf>

/** The actions of a config. The SDK is a file of its own, and loads with the first of them: a site without a config never needs it. @internal */
export const actionsOf = (config: Config): Actions => {
  let making: Promise<Made> | null = null
  const made = (): Promise<Made> => {
    // One that failed to load is asked for again.
    making ??= import("./actions.ts").then((sdk) => sdk.actionsOf(config), (error: unknown) => {
      making = null
      throw error
    })

    return making
  }

  return {
    awaken: async (nft, options) => (await made()).awaken(nft, options),
    name: namingOf(config) === undefined ? undefined : async (nft, name) => (await made()).name(nft, name),
    status: async (nfts, options) => (await made()).status(nfts, options)
  }
}
