/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Whether `/api/alchemy` and `/api/rpc` answer. See `proxy.ts`. */
  readonly VITE_HAS_ALCHEMY: boolean
  /** Whether `/api/opensea` answers. */
  readonly VITE_HAS_OPENSEA: boolean
  /** An RPC of Sepolia, instead of the public one. */
  readonly VITE_SEPOLIA_RPC_URL?: string
}
