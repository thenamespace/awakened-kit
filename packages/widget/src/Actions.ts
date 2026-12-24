/**
 * What the widget asks the page to do. It shows each step and waits for these, and never pretends that one worked.
 *
 * @stability unstable
 * @since 0.1.0
 */
import type { OwnedNft } from "./OwnedNft.ts"

/**
 * What an NFT got when it woke up, for the back of its card.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Awakened {
  /** Its number in the agent registry. */
  readonly agentId?: string | null | undefined
  /** The address of its wallet. */
  readonly wallet?: string | null | undefined
}

/**
 * The steps that need a wallet or a server.
 *
 * **Details**
 *
 * - An action that fails rejects. The widget says so, and the visitor can try again.
 * - `"cancelled"` is for a visitor who closed their wallet: nothing went wrong, and nothing was spent.
 *
 * **Example** (Waking with a function of your own)
 *
 * ```ts import.meta.vitest
 * import type { Actions } from "@awakened-fun/widget"
 *
 * const actions: Actions.Actions = {
 *   awaken: async (nft) => ({ agentId: `${nft.tokenId}` })
 * }
 *
 * actions.name // => undefined
 * ```
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Actions {
  /** Opens the site's wallet dialog. The widget goes on when its `account` is set. */
  readonly connect?: (() => Promise<unknown>) | undefined
  /** Turns the NFT into an agent. */
  readonly awaken?: ((nft: OwnedNft) => Promise<Awakened | "cancelled">) | undefined
  /** Gives it a name. Without this the widget does not ask for one. */
  readonly name?: ((nft: OwnedNft, name: string) => Promise<"named" | "taken" | "cancelled">) | undefined
}
