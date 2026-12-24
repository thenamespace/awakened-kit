import { Check, Code, Copy } from "lucide-react"
import { useState } from "react"

import { Field, Hint } from "../controls/Field.tsx"
import { usePlayground } from "../playground/Playground.tsx"
import { snippetOf } from "../playground/toCode.ts"
import { Button } from "../ui/Button.tsx"
import { Dialog } from "../ui/Dialog.tsx"
import { TextArea } from "../ui/TextArea.tsx"

const Content = () => {
  const { looks, replace } = usePlayground()
  const [isCopied, setIsCopied] = useState(false)
  const [draft, setDraft] = useState("")
  const [problem, setProblem] = useState<string | null>(null)
  const snippet = snippetOf(looks)

  const copy = async () => {
    await navigator.clipboard.writeText(snippet)
    setIsCopied(true)
  }

  const apply = () => {
    try {
      replace(JSON.parse(draft))
      setProblem(null)
      setDraft("")
    } catch (error) {
      setProblem(String(error))
    }
  }

  return (
    <>
      <div className="relative">
        <pre className="max-h-96 overflow-auto overscroll-contain rounded-xl border border-line bg-ground p-4 pr-24 font-mono text-xs leading-relaxed text-zinc-200">{snippet}</pre>
        <Button look="primary" size="small" className="absolute top-3 right-3" onClick={copy}>
          {isCopied ? <Check /> : <Copy />}
          {isCopied ? "Copied" : "Copy"}
        </Button>
      </div>
      {snippet.includes("blob:")
        ? (
          <Hint>
            The blob: links are the files you uploaded. They work in this tab only, so replace them with links of your
            own.
          </Hint>
        )
        : null}
      <Field label="Paste a look" hint="JSON, for the NFT or for everyone, whichever is being changed.">
        <TextArea
          rows={3}
          placeholder={"{ \"preset\": \"holo\", \"card\": { \"layout\": \"full\" } }"}
          value={draft}
          onChange={setDraft}
        />
      </Field>
      {problem === null ? null : <p role="alert" className="text-xs text-red-300">{problem}</p>}
      <Button className="justify-self-start" disabled={draft === ""} onClick={apply}>Use this look</Button>
    </>
  )
}

export const CodeDialog = () => (
  <Dialog
    title="The code for these looks"
    trigger={
      <Button look="primary">
        <Code />
        <span className="max-sm:sr-only">Get the code</span>
      </Button>
    }
  >
    <Content />
  </Dialog>
)
