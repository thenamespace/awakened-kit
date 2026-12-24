import { createFileRoute } from "@tanstack/react-router"

import { paths } from "../seo/pages.ts"
import { origin } from "../server/origin.ts"

export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: () => {
        const site = origin()
        const urls = paths.map((path) => `<url><loc>${new URL(path, site).href}</loc></url>`).join("")

        return new Response(
          `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`,
          { headers: { "content-type": "application/xml" } }
        )
      }
    }
  }
})
