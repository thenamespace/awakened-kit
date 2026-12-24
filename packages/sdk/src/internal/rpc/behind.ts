import * as ChainError from "../../ChainError.ts"
import type { Reader } from "./reader.ts"

/**
 * The failure of a read on a server that has fewer blocks than somebody else saw already. Public RPCs have many servers,
 * and another one can answer the next try.
 *
 * @internal
 */
export const rpcBehind = ({ context }: Reader, detail: string): ChainError.ChainError =>
  new ChainError.ChainError({
    reason: new ChainError.RpcRequestFailed({ detail: `the RPC is behind: ${detail}` }),
    ...context
  })
