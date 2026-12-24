import { useLocation } from "@tanstack/react-router"

import { Header } from "./Header.tsx"
import { isPage, pages } from "./seo/pages.ts"

/** What the server draws. It says what the page is, for a search engine and for a slow connection. A fast one never sees the words. */
export const Loading = () => {
  const { pathname } = useLocation()
  const { description, title } = pages[isPage(pathname) ? pathname : "/"]

  return (
    <div className="flex h-dvh flex-col">
      <Header />
      <main className="late grid flex-1 content-center justify-items-center gap-2 px-6 text-center">
        <h1 className="text-lg font-semibold">{title}</h1>
        <p className="max-w-md text-[13px] leading-relaxed text-pretty text-quiet">{description}</p>
        <noscript className="text-[13px]">Turn JavaScript on to use it.</noscript>
      </main>
    </div>
  )
}
