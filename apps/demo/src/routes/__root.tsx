import { Tooltip } from "@base-ui/react/tooltip"
import { createRootRoute, Link, Outlet } from "@tanstack/react-router"

import { CodeDialog } from "../panels/CodeDialog.tsx"

const link =
  "rounded-lg px-3 py-1.5 whitespace-nowrap max-sm:px-2 text-[13px] font-medium text-quiet transition-colors duration-150 hover:text-white aria-[current=page]:bg-field aria-[current=page]:text-white"

const Mark = () => (
  <svg viewBox="0 0 32 32" className="size-7" aria-hidden="true">
    <rect width="32" height="32" rx="9" fill="#f5b90b" />
    <rect x="4" y="10" width="24" height="12" rx="6" fill="#0d0d0f" />
    <path d="M8 15q2 3 5 0m6 0q3 3 5 0" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
)

const Root = () => (
  <Tooltip.Provider delay={400}>
    <div className="isolate flex h-dvh flex-col">
      <header className="flex h-14 shrink-0 items-center gap-3 border-b border-line px-3 max-sm:gap-1.5">
        <Mark />
        <span className="text-sm font-semibold max-sm:hidden">Awakened widget</span>
        <nav className="flex flex-1 gap-1 sm:ml-3">
          <Link to="/" className={link}>Studio</Link>
          <Link to="/site" className={link}>On a site</Link>
          <Link to="/testnet" className={link}>Testnet</Link>
          <Link to="/dashboard" className={link}>Dashboard</Link>
        </nav>
        <CodeDialog />
      </header>
      <div className="min-h-0 flex-1">
        <Outlet />
      </div>
    </div>
  </Tooltip.Provider>
)

export const Route = createRootRoute({ component: Root })
