import { Link } from "@tanstack/react-router"
import type { ReactNode } from "react"

import { pages, paths, siteName } from "./seo/pages.ts"

const Mark = () => (
  <svg viewBox="0 0 32 32" className="size-7" aria-hidden="true">
    <rect width="32" height="32" rx="9" fill="#f5b90b" />
    <rect x="4" y="10" width="24" height="12" rx="6" fill="#0d0d0f" />
    <path d="M8 15q2 3 5 0m6 0q3 3 5 0" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
)

export const Header = ({ children }: { readonly children?: ReactNode }) => (
  <header className="flex h-14 shrink-0 items-center gap-3 border-b border-line px-3 max-sm:gap-1.5">
    <Mark />
    <span className="text-sm font-semibold whitespace-nowrap max-sm:hidden">{siteName}</span>
    <nav className="flex flex-1 gap-1 sm:ml-3">
      {paths.map((path) => (
        <Link
          key={path}
          to={path}
          className="rounded-lg px-3 py-1.5 text-[13px] font-medium whitespace-nowrap text-quiet transition-colors duration-150 hover:text-white aria-[current=page]:bg-field aria-[current=page]:text-white max-sm:px-2"
        >
          {pages[path].link}
        </Link>
      ))}
    </nav>
    {children}
  </header>
)
