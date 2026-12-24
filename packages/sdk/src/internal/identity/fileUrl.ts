import * as Effect from "effect/Effect"
import * as Str from "effect/String"

import * as AgentError from "../../AgentError.ts"
import type * as AwakenedError from "../../AwakenedError.ts"
import type * as EffectIdentity from "../../effect/Identity.ts"
import type * as Identity from "../../Identity.ts"
import { toDataUrl } from "../agentFile/agentFile.ts"

const uploadFailed = (context: AwakenedError.Context, fields: AwakenedError.ReasonFields) =>
  new AgentError.AgentError({ reason: new AgentError.FileUploadFailed(fields), ...context })

/**
 * An upload of effects from one of promises.
 *
 * @internal
 */
export const fromPromise =
  (upload: Identity.Upload, context: AwakenedError.Context): EffectIdentity.Upload<AgentError.AgentError> => (file) =>
    Effect.tryPromise({
      try: (signal) => upload(file, { signal }),
      catch: (cause) => uploadFailed(context, { cause })
    })

/**
 * Where a new agent's file is: at the URL the app gave, where the app's upload put it, or in the URL itself.
 *
 * **Details**
 *
 * A write can be planned more than once: to show it, to simulate it and to send it. The upload runs for the first of them,
 * and again only when it failed.
 *
 * @internal
 */
export const makeFileUrl = <E>(
  options: EffectIdentity.register.File<E>
): (context: AwakenedError.Context) => Effect.Effect<string, E | AgentError.AgentError> => {
  const { file, fileUrl, upload } = options
  if (file === undefined) return () => Effect.succeed(fileUrl)
  if (upload === undefined) return () => Effect.sync(() => toDataUrl(file))

  let uploaded: string | undefined

  return Effect.fnUntraced(function*(context) {
    if (uploaded !== undefined) return uploaded

    const url: unknown = yield* upload(file)
    if (!Str.isString(url) || Str.isEmpty(Str.trim(url))) {
      return yield* uploadFailed(context, { detail: "it answered with no URL" })
    }

    return uploaded = url
  })
}
