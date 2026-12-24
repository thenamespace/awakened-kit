import { forward, refuse } from "./forward.ts"
import { keys } from "./keys.ts"

/** An account's NFTs, and the collection a contract belongs to. */
const paths = /^api\/v2\/chain\/[a-z_]+\/(?:account\/0x[\da-f]{40}\/nfts|contract\/0x[\da-f]{40})$/iu

export const askOpenSea = (request: Request, path: string) => {
  const key = keys().openSea
  if (!paths.test(path)) return refuse(404, "There is nothing here.")

  return forward(request, {
    url: `https://api.opensea.io/${path}${new URL(request.url).search}`,
    key,
    headers: { "x-api-key": key }
  })
}
