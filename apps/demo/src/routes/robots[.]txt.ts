import { createFileRoute } from "@tanstack/react-router"

import { origin } from "../server/origin.ts"

export const Route = createFileRoute("/robots.txt")({
  server: {
    handlers: {
      GET: () =>
        new Response(`User-agent: *\nDisallow: /api/\n\nSitemap: ${origin()}/sitemap.xml\n`, {
          headers: { "content-type": "text/plain" }
        })
    }
  }
})
