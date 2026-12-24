/**
 * @title Answering from your own server
 *
 * Turn an error into an HTTP status, so that your clients know whether to try again.
 */
import { Agent, type Awakened, AwakenedError, type Nft } from "@awakened-fun/sdk"

const statusOf = (error: AwakenedError.AwakenedError): number => {
  if (error._tag === "InputError") return 400
  if (error.reason._tag === "NotHolder") return 403
  if (error.reason._tag === "NotRegistered" || error.reason._tag === "TokenNotFound") return 404

  return error.isRetryable ? 503 : 500
}

export const program = async (awakened: Awakened.Awakened, nft: Nft.Nft): Promise<Response> => {
  try {
    const { ensName, identity, profile } = await Agent.get(awakened, { nft })

    // JSON has no `bigint`, so send IDs as text.
    return Response.json({ agentId: identity?.agentId.toString() ?? null, name: profile?.name ?? null, ensName })
  } catch (error) {
    if (!AwakenedError.isAwakenedError(error)) throw error

    // `code` is stable. The messages are for people and can change.
    return Response.json({ code: error.code, message: error.shortMessage }, { status: statusOf(error) })
  }
}
