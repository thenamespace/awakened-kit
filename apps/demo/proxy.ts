/** Sends what the page asks for on to Alchemy and OpenSea with this machine's keys, so no key is ever in the page. */
import type { ProxyOptions } from "vite"

const networks = ["eth-mainnet", "base-mainnet", "robinhood-mainnet"] as const

const to = (target: string, path: string, into: string, headers: Record<string, string>): ProxyOptions => ({
  target,
  changeOrigin: true,
  headers,
  rewrite: (url) => url.replace(path, into),
  configure: (proxy) => {
    proxy.on("proxyReq", (request) => {
      // They are about this page, and nobody else's business.
      for (const name of ["cookie", "origin", "referer"]) request.removeHeader(name)
    })
  }
})

export const proxyOf = (
  { ALCHEMY_API_KEY: alchemy, OPENSEA_API_KEY: openSea }: Record<string, string>
): Record<string, ProxyOptions> => ({
  ...(alchemy
    ? Object.fromEntries(networks.flatMap((network) => {
      const target = `https://${network}.g.alchemy.com`
      const headers = { authorization: `Bearer ${alchemy}` }

      return [
        [`/api/rpc/${network}`, to(target, `/api/rpc/${network}`, "/v2", headers)],
        [`/api/alchemy/${network}`, to(target, `/api/alchemy/${network}`, "/nft/v3", headers)]
      ]
    }))
    : {}),
  ...(openSea
    ? { "/api/opensea": to("https://api.opensea.io", "/api/opensea", "", { "x-api-key": openSea }) }
    : {})
})
