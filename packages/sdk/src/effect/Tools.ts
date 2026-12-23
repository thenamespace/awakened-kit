/**
 * Tools for agents in the ERC-8257 registry, with the client read from the `Awakened` service and failures in the
 * error channel.
 *
 * @stability unstable
 * @since 0.1.0
 */
import * as Effect from "effect/Effect"

import * as reads from "../internal/tools/get.ts"
import * as Root from "../Tools.ts"
import type * as Write from "../Write.ts"
import { Awakened } from "./Awakened.ts"

/**
 * What a tool costs, in one token and for one call; see `Tools.Price` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Price = Root.Price

/**
 * Something an account needs to use a tool, for programs that read the manifest only; see `Tools.Requirement` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Requirement = Root.Requirement

/**
 * What a tool's operator says about how it runs; see `Tools.Verifiability` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Verifiability = Root.Verifiability

/**
 * What a tool is, in its creator's words, before it is published; see `Tools.ManifestInput` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type ManifestInput = Root.ManifestInput

/**
 * A tool's manifest, as its JSON is; see `Tools.Manifest` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Manifest = Root.Manifest

/**
 * Who can use a tool; see `Tools.Access` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Access = Root.Access

/**
 * Whether an account can use a tool; see `Tools.Permission` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Permission = Root.Permission

/**
 * The checks of ERC-8257; see `Tools.Check` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Check = Root.Check

/**
 * A tool that passed the checks; see `Tools.Tool` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Tool = Root.Tool

/**
 * A tool as it was published; see `Tools.Published` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Published = Root.Published

/**
 * Types of `Tools.publish`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace publish {
  /**
   * What `Tools.publish` fails with; see `Tools.publish.ErrorType` in the Promise API.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.publish.ErrorType
}

/**
 * Lists a tool in the registry; see `Tools.publish` in the Promise API.
 *
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const publish: (options: Root.publish.Options) => Write.Write<Published, publish.ErrorType> = Root.publish

/**
 * Types of `Tools.update`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace update {
  /**
   * What `Tools.update` fails with; see `Tools.update.ErrorType` in the Promise API.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.update.ErrorType
}

/**
 * Changes a tool's manifest; see `Tools.update` in the Promise API.
 *
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const update: (options: Root.update.Options) => Write.Write<Published, update.ErrorType> = Root.update

/**
 * Types of `Tools.setAccess`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace setAccess {
  /**
   * What `Tools.setAccess` fails with; see `Tools.setAccess.ErrorType` in the Promise API.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.setAccess.ErrorType
}

/**
 * Says who can use a tool; see `Tools.setAccess` in the Promise API.
 *
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const setAccess: (options: Root.setAccess.Options) => Write.Write<void, setAccess.ErrorType> = Root.setAccess

/**
 * Types of `Tools.remove`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace remove {
  /**
   * What `Tools.remove` fails with; see `Tools.remove.ErrorType` in the Promise API.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.remove.ErrorType
}

/**
 * Takes a tool out of the registry for good; see `Tools.remove` in the Promise API.
 *
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const remove: (options: Root.remove.Options) => Write.Write<void, remove.ErrorType> = Root.remove

/**
 * Types of `Tools.get`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace get {
  /**
   * What `Tools.get` fails with; see `Tools.get.ErrorType` in the Promise API.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.get.ErrorType
}

/**
 * Reads a tool and checks it; see `Tools.get` in the Promise API.
 *
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const get = (
  options: Root.get.Parameters
): Effect.Effect<Tool, get.ErrorType, Awakened> => Effect.flatMap(Awakened, (awakened) => reads.get(awakened, options))

/**
 * Types of `Tools.canUse`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace canUse {
  /**
   * What `Tools.canUse` fails with; see `Tools.canUse.ErrorType` in the Promise API.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.canUse.ErrorType
}

/**
 * Whether an account can use a tool now; see `Tools.canUse` in the Promise API.
 *
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const canUse = (
  options: Root.canUse.Parameters
): Effect.Effect<Permission, canUse.ErrorType, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => reads.canUse(awakened, options))
