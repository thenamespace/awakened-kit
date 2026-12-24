/**
 * What the widget needs done outside of itself. With a `Config` the SDK does all of it but `connect`, and an action the site sets wins.
 *
 * @stability unstable
 * @since 0.1.0
 */
import type { OwnedNft } from "./OwnedNft.ts"

/**
 * What an NFT has once it is awake, for the back of its card.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Awakened {
  /** Its number in the agent registry. */
  readonly agentId?: string | null | undefined
  /** The address of its wallet, once there is one. */
  readonly wallet?: string | null | undefined
  /** The full name it has already, such as `momo.example.eth`. */
  readonly name?: string | null | undefined
  /** The last transaction that woke it. */
  readonly hash?: string | null | undefined
  /** Why something after the registration did not work. The NFT is awake all the same. */
  readonly error?: unknown
}

/**
 * What waking waits for.
 *
 * **Details**
 *
 * - `confirm`: the visitor's wallet. It starts with this one.
 * - `next`: the wallet again, for one more part.
 * - `owners`: the other owners of the visitor's Safe.
 * - `sent`: the chain. There is nothing left to cancel.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Progress = "confirm" | "next" | "owners" | "sent"

/**
 * The steps that need a wallet, the chain or a server.
 *
 * **Details**
 *
 * - An action that fails rejects. The widget says so, and the visitor can try again. It has words of its own for some of the SDK's errors.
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
  /**
   * Opens the site's wallet dialog. The widget goes on when its `account` is set, also when that is a while after this resolves: many
   * wallet dialogs do not say when somebody is done with them.
   */
  readonly connect?: (() => unknown) | undefined
  /** Turns the NFT into an agent. Tell `onProgress` what it waits for. */
  readonly awaken?:
    | ((
      nft: OwnedNft,
      options: { readonly onProgress: (progress: Progress) => void }
    ) => Promise<Awakened | "cancelled">)
    | undefined
  /**
   * Gives it a name. Without this the widget does not ask for one. Answer with the full `address` when it is not the name and the button's
   * `parent`. `refused` is for a name that nobody can have.
   */
  readonly name?:
    | ((
      nft: OwnedNft,
      name: string
    ) => Promise<"named" | { readonly address: string } | "taken" | "refused" | "cancelled">)
    | undefined
  /** Which of these are awake already, in the same order: `null` for one that is asleep, or that you know nothing about. */
  readonly status?:
    | ((
      nfts: ReadonlyArray<OwnedNft>,
      options: { readonly account: string | null }
    ) => Promise<ReadonlyArray<Awakened | null>>)
    | undefined
}
