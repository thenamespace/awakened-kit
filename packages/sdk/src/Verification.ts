/**
 * What `Agent.verify` answers: whether the parts of an agent belong together, check by check.
 *
 * **Gotchas**
 *
 * `valid` means that the identity, the wallet and the name are this NFT's. It does not mean that the agent is honest, and
 * not that the collection is the one it looks like: a copy of a famous collection can have a valid agent.
 *
 * @stability unstable
 * @since 0.1.0
 */
import type * as AgentError from "./AgentError.ts"
import type * as ChainError from "./ChainError.ts"
import type * as ConfigError from "./ConfigError.ts"
import type * as IndexerError from "./IndexerError.ts"
import type * as Nft from "./Nft.ts"

/**
 * The checks together.
 *
 * **Details**
 *
 * - `"invalid"`: a check failed. The chain says something else than the agent does.
 * - `"unknown"`: no check failed, and one that can fail could not be read. Try again.
 * - `"valid"`: every check that can fail passed, or is about something the agent does not have. There can be warnings.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Verdict = "valid" | "invalid" | "unknown"

/**
 * How one check ended.
 *
 * **Details**
 *
 * - `"passed"` and `"failed"` were both read. Only `failed` makes an agent invalid.
 * - `"warning"`: something a careful app shows, and no proof of anything.
 * - `"skipped"`: the agent does not have what the check is about, such as a name.
 * - `"unknown"`: it could not be read. The check's `error` says why.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Outcome = "passed" | "failed" | "warning" | "skipped" | "unknown"

/**
 * What is checked.
 *
 * **Details**
 *
 * These can fail:
 *
 * - `"identity.bound"`: the agent ID belongs to the NFT (ERC-8217 `bindingOf`).
 * - `"wallet.address"`: the NFT's wallet says that it is this NFT's (ERC-6551 `token`).
 * - `"name.record"`: the name has the record that confirms the agent (ENSIP-25).
 *
 * These can only warn:
 *
 * - `"identity.unique"`: the NFT has no second agent.
 * - `"identity.file"`: the agent's file is one (ERC-8004).
 * - `"identity.registration"`: the file names this agent, so it was not taken from another one.
 * - `"wallet.access"`: nobody next to the holder can use the NFT's wallet (`NftWalletAccess`). It is `"unknown"` with an RPC
 *   that does not serve the wallet's whole history.
 * - `"name.address"`: the name points to the NFT's wallet.
 * - `"name.claimed"`: the agent's file has the name `Agent.verify` was given.
 * - `"payments.address"`: the agent is paid at its holder's address or the NFT's wallet (ERC-8004 `getAgentWallet`). After
 *   a sale it can still be the seller's.
 * - `"endpoint.domain"`: the domains in the file's endpoints name this agent too (ERC-8004). It is `"skipped"` when a domain
 *   does not say which agents it has, because the standard does not ask it to.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type CheckId =
  | "identity.bound"
  | "identity.unique"
  | "identity.file"
  | "identity.registration"
  | "wallet.address"
  | "wallet.access"
  | "name.record"
  | "name.address"
  | "name.claimed"
  | "payments.address"
  | "endpoint.domain"

/**
 * One check and how it ended.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Check {
  readonly id: CheckId
  readonly outcome: Outcome
  /** What was found, in a sentence for people. */
  readonly message: string
  /** Why the outcome is `"unknown"`, and `null` for every other one. */
  readonly error:
    | AgentError.AgentError
    | ChainError.ChainError
    | ConfigError.ConfigError
    | IndexerError.IndexerError
    | null
}

/**
 * An agent, checked.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Verification {
  readonly verdict: Verdict
  readonly nft: Nft.Nft
  readonly agentId: bigint
  /** The block of the NFT's chain that everything there was read at. */
  readonly blockNumber: bigint
  /** Every check, always in the same order. */
  readonly checks: ReadonlyArray<Check>
}
