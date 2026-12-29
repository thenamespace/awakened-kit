import type { Appearance } from "@awakened-fun/widget"

import { Toggle } from "../controls/Toggle.tsx"

const facts = [
  { key: "name", label: "Name" },
  { key: "agent", label: "Agent number" },
  { key: "wallet", label: "Wallet" },
  { key: "nft", label: "The NFT it was" }
] as const

/** What the back says. */
export const FactChoice = (
  { onChange, value = facts.map(({ key }) => key) }: {
    readonly value: ReadonlyArray<Appearance.Fact> | undefined
    readonly onChange: (facts: ReadonlyArray<Appearance.Fact>) => void
  }
) => (
  <div className="grid gap-2">
    <div className="text-[13px] font-medium text-zinc-200">On the back once it is awake</div>
    {facts.map(({ key, label }) => (
      <Toggle
        key={key}
        label={label}
        value={value.includes(key)}
        onChange={(isOn) =>
          onChange(facts.map((fact) => fact.key).filter((each) => each === key ? isOn : value.includes(each)))}
      />
    ))}
  </div>
)
