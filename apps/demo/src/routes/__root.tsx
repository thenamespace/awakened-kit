import { createRootRoute, HeadContent, lazyRouteComponent, Scripts } from "@tanstack/react-router"
import type { ReactNode } from "react"

import { Loading } from "../Loading.tsx"
import { NotFound } from "../NotFound.tsx"
import { headOf } from "../seo/headOf.ts"
import { isPage } from "../seo/pages.ts"
import { describeServer } from "../server/describeServer.ts"
import styles from "../styles.css?url"

const Document = ({ children }: { readonly children: ReactNode }) => (
  <html lang="en">
    <head>
      <HeadContent />
    </head>
    <body>
      {children}
      <Scripts />
    </body>
  </html>
)

export const Route = createRootRoute({
  head: ({ loaderData, matches }) => {
    // For an address without a page there is only this route.
    const path = matches.length > 1 ? matches.at(-1)?.pathname ?? "" : ""
    const page = loaderData !== undefined && isPage(path)
      ? headOf(loaderData.origin, path)
      : { meta: [{ title: "Not found" }, { name: "robots", content: "noindex" }], links: [] }

    return {
      meta: [
        { charSet: "utf-8" },
        { name: "viewport", content: "width=device-width, initial-scale=1" },
        { name: "theme-color", content: "#0a0a0b" },
        { name: "color-scheme", content: "dark" },
        ...page.meta
      ],
      links: [
        { rel: "stylesheet", href: styles },
        { rel: "icon", href: "/icon.svg", type: "image/svg+xml" },
        { rel: "icon", href: "/icon-32.png", type: "image/png", sizes: "32x32" },
        { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
        { rel: "manifest", href: "/site.webmanifest" },
        ...page.links
      ]
    }
  },
  // The server says what it has keys for and what the page is about. 3D, custom elements and a wallet need a browser.
  ssr: "data-only",
  loader: () => describeServer(),
  staleTime: Number.POSITIVE_INFINITY,
  shellComponent: Document,
  pendingComponent: Loading,
  pendingMinMs: 0,
  notFoundComponent: NotFound,
  component: lazyRouteComponent(() => import("../App.tsx"), "App")
})
