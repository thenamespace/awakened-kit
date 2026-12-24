import { Choice } from "../controls/Choice.tsx"
import { Hint } from "../controls/Field.tsx"
import { Toggle } from "../controls/Toggle.tsx"
import { usePlayground } from "../playground/Playground.tsx"

const wallet = { yes: "Confirms", cancel: "Says no", fail: "Fails", wait: "Never answers" } as const

export const AnswersPanel = () => {
  const { answer, answers } = usePlayground()

  return (
    <>
      <Hint>
        Nothing here touches a chain yet. Choose what the pretend wallet and server answer to see every way it can go.
      </Hint>
      <Choice
        label="Connecting"
        of={["yes", "fail"] as const}
        value={answers.connect}
        labelOf={(value) => value === "yes" ? "Works" : "Fails"}
        onChange={(value) => answer({ connect: value })}
      />
      <Choice
        label="Awakening"
        of={["yes", "cancel", "fail", "wait"] as const}
        value={answers.awaken}
        labelOf={(value) => wallet[value]}
        onChange={(value) => answer({ awaken: value })}
      />
      <Toggle
        label="Ask for a name"
        hint="Without names, it is awake with the NFT's own name."
        value={answers.hasNames}
        onChange={(value) => answer({ hasNames: value })}
      />
      {answers.hasNames
        ? (
          <Choice
            label="Naming"
            of={["yes", "taken", "cancel", "fail"] as const}
            value={answers.name}
            labelOf={(value) => ({ yes: "Free", taken: "Taken", cancel: "Says no", fail: "Fails" })[value]}
            onChange={(value) => answer({ name: value })}
          />
        )
        : null}
    </>
  )
}
