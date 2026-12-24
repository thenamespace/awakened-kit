import { createFileRoute } from "@tanstack/react-router"
import { useState } from "react"

import { type Panel, panels, type View } from "../panels/panels.ts"
import { type Asked, Preview } from "../playground/Preview.tsx"

const Studio = () => {
  const [name, setName] = useState("Preset")
  const [asked, setAsked] = useState<Asked>({ view: "sealed" })
  const [view, setView] = useState<View>("sealed")
  const panel = panels.find((each) => each.name === name)

  const ask = (next: View) => {
    setView(next)
    setAsked({ view: next })
  }

  /** Goes to a step where the settings can be seen, unless it is there. */
  const open = ({ name: next, views: [first, ...rest] }: Panel) => {
    setName(next)
    if (first !== undefined && first !== view && !rest.includes(view)) ask(first)
  }

  return (
    <main className="flex h-full max-lg:flex-col">
      <h1 className="sr-only">Studio</h1>
      <section aria-label="Preview" className="min-h-0 min-w-0 flex-1">
        <Preview asked={asked} view={view} onAsk={ask} onView={setView} />
      </section>
      <section
        aria-label="Settings"
        className="flex min-h-0 shrink-0 border-line max-lg:h-[42%] max-lg:flex-col max-lg:border-t lg:w-[460px] lg:border-l"
      >
        <nav aria-label="Settings" className="flex shrink-0 gap-0.5 overflow-auto p-2 lg:w-28 lg:flex-col">
          {panels.map((each) => (
            <button
              key={each.name}
              type="button"
              aria-current={each.name === name ? "true" : undefined}
              className="shrink-0 rounded-lg px-3 py-1.5 text-left text-[13px] text-quiet hover:text-white aria-[current=true]:bg-field aria-[current=true]:text-white"
              onClick={() => open(each)}
            >
              {each.name}
            </button>
          ))}
        </nav>
        <div key={name} className="min-h-0 min-w-0 flex-1 overflow-y-auto bg-panel p-4">
          <div className="grid gap-5">
            <h2 className="text-base font-semibold">{name}</h2>
            {panel === undefined ? null : <panel.Fields />}
          </div>
        </div>
      </section>
    </main>
  )
}

export const Route = createFileRoute("/")({ component: Studio })
