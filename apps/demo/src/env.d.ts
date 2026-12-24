/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** An RPC of Sepolia, instead of the public one. */
  readonly VITE_SEPOLIA_RPC_URL?: string
}
