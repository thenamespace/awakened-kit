import { Link } from "@tanstack/react-router"

export const NotFound = () => (
  <main className="grid h-full content-center justify-items-center gap-3 p-6 text-center">
    <h1 className="text-lg font-semibold">There is no such page</h1>
    <Link to="/" className="text-[13px] text-quiet underline underline-offset-4 hover:text-white">
      Go to the studio
    </Link>
  </main>
)
