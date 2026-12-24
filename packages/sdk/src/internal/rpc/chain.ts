import * as Effect from "effect/Effect"
import { getChainId } from "viem/actions"

import * as ConfigError from "../../ConfigError.ts"
import type { Reader } from "./reader.ts"

/**
 * Fails with `error`, or with `ConfigError` (`InvalidOption`) when the RPC serves another chain, which explains it.
 *
 * **Details**
 *
 * It costs a request, so it is only for an error that a wrong RPC gives too: a contract that is not there, or agents that
 * are missing.
 *
 * @internal
 */
export const failUnlessWrongChain = <E>(
  reader: Reader,
  error: E
): Effect.Effect<never, ConfigError.ConfigError | E> =>
  Effect.tryPromise(() => getChainId(reader.client)).pipe(
    // An RPC that does not say explains nothing, and `error` stands.
    Effect.orElseSucceed(() => reader.chainId),
    Effect.flatMap((chainId) =>
      Effect.fail(
        chainId === reader.chainId
          ? error
          : new ConfigError.ConfigError({
            reason: new ConfigError.InvalidOption({
              option: `transports[${reader.chainId}]`,
              value: chainId,
              detail: `the RPC serves chain ${chainId}, not ${reader.chainId}`
            }),
            ...reader.context
          })
      )
    )
  )
