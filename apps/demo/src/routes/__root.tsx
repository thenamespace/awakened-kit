import { createRootRoute, Link, Outlet } from "@tanstack/react-router"

const link =
  "rounded-lg px-3 py-1.5 text-[13px] text-quiet hover:text-white aria-[current=page]:bg-field aria-[current=page]:text-white"

const Root = () => (
  <div className="flex h-dvh flex-col">
    <header className="flex h-12 shrink-0 items-center gap-4 border-b border-line px-4">
      <span className="text-sm font-semibold max-sm:hidden">Awakened widget</span>
      <nav className="flex gap-1">
        <Link to="/" className={link}>Studio</Link>
        <Link to="/gallery" className={link}>Gallery</Link>
        <Link to="/site" className={link}>On a site</Link>
      </nav>
    </header>
    <div className="min-h-0 flex-1">
      <Outlet />
    </div>
  </div>
)

export const Route = createRootRoute({ component: Root })
