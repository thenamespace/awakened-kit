import { createFileRoute } from "@tanstack/react-router"
import { useState } from "react"

import { Inspector } from "../panels/Inspector.tsx"
import { type Panel, panels, type View } from "../panels/panels.ts"
import { type Asked, Preview } from "../playground/Preview.tsx"

const Studio = () => {
  const [panel, setPanel] = useState<Panel | undefined>(panels[0])
  const [asked, setAsked] = useState<Asked>({ view: "sealed" })
  const [view, setView] = useState<View>("sealed")

  const ask = (next: View) => {
    setView(next)
    setAsked({ view: next })
  }

  /** Goes to a step where the settings can be seen, unless it is there. */
  const open = (next: Panel) => {
    const [first] = next.views
    setPanel(next)
    if (first !== undefined && !next.views.includes(view)) ask(first)
  }

  return (
    <main className="flex h-full stacked:flex-col">
      <h1 className="sr-only">Studio</h1>
      <section aria-label="Preview" className="min-h-0 min-w-0 flex-1">
        <Preview asked={asked} view={view} onAsk={ask} onView={setView} />
      </section>
      {panel === undefined ? null : <Inspector panel={panel} onOpen={open} />}
    </main>
  )
}

export const Route = createFileRoute("/")({ component: Studio })
