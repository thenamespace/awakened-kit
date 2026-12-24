import { useId, useState } from "react"

import { usePlayground } from "../playground/Playground.tsx"
import { snippetOf, toCode } from "../playground/toCode.ts"

const box = "w-full rounded-lg border-0 bg-field p-3 font-mono text-xs leading-relaxed text-white"

export const CodePanel = () => {
  const id = useId()
  const { appearance, replace } = usePlayground()
  const [isCopied, setIsCopied] = useState(false)
  const [draft, setDraft] = useState("")
  const [problem, setProblem] = useState<string | null>(null)
  const snippet = snippetOf(appearance)

  const copy = async () => {
    await navigator.clipboard.writeText(snippet)
    setIsCopied(true)
  }

  const apply = () => {
    try {
      replace(JSON.parse(draft))
      setProblem(null)
    } catch (error) {
      setProblem(String(error))
    }
  }

  return (
    <>
      <pre className={`${box} overflow-x-auto`}>{snippet}</pre>
      <div className="flex gap-2">
        <button
          type="button"
          className="h-9 rounded-lg bg-white px-4 text-[13px] font-medium text-black"
          onClick={copy}
        >
          {isCopied ? "Copied" : "Copy"}
        </button>
        <button
          type="button"
          className="h-9 rounded-lg bg-field px-4 text-[13px] text-zinc-300 hover:text-white"
          onClick={() => replace({})}
        >
          Start again
        </button>
      </div>
      {toCode(appearance).includes("blob:") ?
        (
          <p className="text-xs leading-snug text-quiet">
            The blob: links are the files you uploaded. They work in this tab only, so replace them with links of your
            own.
          </p>
        ) :
        null}
      <div className="grid gap-1.5">
        <label htmlFor={id} className="text-[13px] font-medium text-zinc-200">Paste a look</label>
        <textarea
          id={id}
          rows={6}
          spellCheck={false}
          className={`${box} resize-y`}
          placeholder={"{ \"preset\": \"holo\", \"card\": { \"layout\": \"full\" } }"}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
        />
        {problem === null ? null : <p role="alert" className="text-xs text-red-300">{problem}</p>}
        <button
          type="button"
          disabled={draft === ""}
          className="h-9 justify-self-start rounded-lg bg-field px-4 text-[13px] text-zinc-300 hover:text-white disabled:opacity-50"
          onClick={apply}
        >
          Use this JSON
        </button>
      </div>
    </>
  )
}
