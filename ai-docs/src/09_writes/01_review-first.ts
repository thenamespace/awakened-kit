/**
 * @title Showing a write before the wallet opens
 *
 * Plan a write, show what it does, and send exactly that plan once the user agrees.
 */
import { AgentFile, type Awakened, Identity, type Nft, Payments, Write } from "@awakened-fun/sdk"

export const program = async (
  awakened: Awakened.Awakened,
  nft: Nft.Nft,
  confirm: (lines: ReadonlyArray<string>) => Promise<boolean> = async () => true
) => {
  const file = AgentFile.make({ name: "Momo", description: "Plays chess.", image: "https://example.com/momo.png" })

  // Reads the chain and checks everything. It does not open the wallet.
  const plan = await Write.prepare(awakened, [Identity.register({ nft, file }), Payments.set({ nft })])

  const signatures = plan.requirements.filter((requirement) => requirement.kind === "signature")
  const lines = [
    ...plan.steps.map(({ description }) => description),
    // The wallet asks for these when the plan is sent.
    ...signatures.map(({ description }) => description),
    // Such as a file that costs a lot of gas.
    ...plan.warnings.map(({ message }) => message)
  ]
  if (!(await confirm(lines))) return null

  // The same plan, not the writes again: the user gets what they saw.
  const { hash, value: [{ agentId }] } = await Write.send(awakened, plan)

  return { agentId, hash }
}
