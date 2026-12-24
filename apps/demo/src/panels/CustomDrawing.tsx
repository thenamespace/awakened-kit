import type { Pattern } from "@awakened-fun/widget"
import { useId, useState } from "react"

export const firstDrawing = `// Runs on a 2D canvas, from -reach to reach.
const step = 60 / density
for (let y = -reach; y < reach; y += step) {
  for (let x = -reach; x < reach; x += step) {
    context.fillStyle = color(Math.floor(random() * colors.length))
    context.beginPath()
    context.arc(x, y, step * (0.1 + random() * 0.4), 0, 7)
    context.fill()
  }
}`

/** The typed code as a drawing. It is the visitor's own code, run on the visitor's own page. */
export const drawingOf = (code: string): Pattern.Custom["draw"] =>
  new Function(
    "{ context, reach, density, colors, color, random, picture, figure, logo, title, number }",
    code
  ) as Pattern.Custom["draw"]

export const CustomDrawing = ({ onDraw }: { readonly onDraw: (draw: Pattern.Custom["draw"]) => void }) => {
  const id = useId()
  const [code, setCode] = useState(firstDrawing)
  const [problem, setProblem] = useState<string | null>(null)

  const run = () => {
    try {
      onDraw(drawingOf(code))
      setProblem(null)
    } catch (error) {
      setProblem(String(error))
    }
  }

  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="text-[13px] font-medium text-zinc-200">Your drawing</label>
      <textarea
        id={id}
        rows={12}
        spellCheck={false}
        className="w-full resize-y rounded-lg border-0 bg-field p-3 font-mono text-xs leading-relaxed text-white"
        value={code}
        onChange={(event) => setCode(event.target.value)}
      />
      {problem === null ? null : <p role="alert" className="text-xs text-red-300">{problem}</p>}
      <button
        type="button"
        className="h-9 justify-self-start rounded-lg bg-white px-4 text-[13px] font-medium text-black"
        onClick={run}
      >
        Draw it
      </button>
    </div>
  )
}
