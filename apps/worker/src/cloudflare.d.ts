/** What `wrangler.jsonc` binds, and the secrets. The whole of Cloudflare's types would clash with the browser's, which viem needs. */
declare module "cloudflare:workers" {
  import type { KVNamespace, RateLimit } from "@cloudflare/workers-types"

  export const env: {
    readonly LOOKS: KVNamespace
    readonly VISITORS: RateLimit
    readonly PICTURES: RateLimit
    readonly ALCHEMY_API_KEY?: string
    readonly OPENSEA_API_KEY?: string
    readonly IPFS_GATEWAY?: string
  }
  export const waitUntil: (promise: Promise<unknown>) => void
}
