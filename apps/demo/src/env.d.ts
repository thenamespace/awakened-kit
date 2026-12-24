/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Finds real NFTs. It ends up in the page, so it is for your own machine only. */
  readonly VITE_ALCHEMY_API_KEY?: string
  /** An RPC of Sepolia, instead of the public one. */
  readonly VITE_SEPOLIA_RPC_URL?: string
}
