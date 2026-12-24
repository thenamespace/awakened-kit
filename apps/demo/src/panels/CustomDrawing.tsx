import type { Pattern } from "@awakened-fun/widget"
import { useState } from "react"

import { Field } from "../controls/Field.tsx"
import { Button } from "../ui/Button.tsx"
import { TextArea } from "../ui/TextArea.tsx"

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
    <div className="grid gap-2">
      <Field label="Your drawing">
        <TextArea rows={12} value={code} onChange={setCode} />
      </Field>
      {problem === null ? null : <p role="alert" className="text-xs text-red-300">{problem}</p>}
      <Button look="primary" className="justify-self-start" onClick={run}>Draw it</Button>
    </div>
  )
}
