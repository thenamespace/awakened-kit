import { AgentError, ChainError, WalletError } from "@awakened-fun/sdk"
import type { Actions } from "@awakened-fun/widget"

/** What the pretend wallet and the pretend server say. */
export interface Answers {
  readonly connect: "yes" | "fail"
  readonly awaken: "yes" | "slow" | "twice" | "cancel" | "not-holder" | "no-funds" | "late" | "fail" | "wait"
  readonly name: "yes" | "taken" | "refused" | "cancel" | "fail"
  readonly hasNames: boolean
}

const after = <A>(seconds: number, answer: () => A): Promise<A> =>
  new Promise((resolve, reject) => {
    setTimeout(() => {
      try {
        resolve(answer())
      } catch (error) {
        reject(error)
      }
    }, seconds * 1000)
  })

const refuse = (): never => {
  throw failures.fail()
}

const anybody = "0x1f0A4c3b2D5E6f708192A3b4C5d6E7f8091a2B3c"

/** The errors the SDK would have, so the widget finds the same words for them. */
const failures = {
  fail: () => new Error("The pretend wallet was told to fail."),
  "not-holder": () =>
    new AgentError.AgentError({ reason: new AgentError.NotHolder({ holder: anybody, sender: anybody }) }),
  "no-funds": () => new WalletError.WalletError({ reason: new WalletError.InsufficientEth({}) }),
  late: () => new ChainError.ChainError({ reason: new ChainError.ReceiptTimeout({}) })
}

const wake = async (
  answer: Answers["awaken"],
  onProgress: (progress: Actions.Progress) => void
): Promise<Actions.Awakened | "cancelled"> => {
  await after(answer === "wait" ? 3600 : 1.1, () => undefined)
  if (answer === "cancel") return "cancelled"
  if (answer === "fail" || answer === "not-holder" || answer === "no-funds") throw failures[answer]()
  onProgress("sent")
  if (answer === "twice") {
    await after(1.5, () => onProgress("next"))
    await after(1.5, () => onProgress("sent"))
  }
  await after(answer === "slow" ? 9 : 1.2, () => undefined)
  if (answer === "late") throw failures.late()

  return { agentId: "22791", wallet: anybody }
}

/** Actions that send nothing anywhere: no wallet, no transaction and no name. */
export const pretendActions = ({ awaken, connect, hasNames, name }: Answers): Actions.Actions => ({
  connect: () => after(0.7, () => connect === "fail" ? refuse() : undefined),
  awaken: (_nft, { onProgress }) => wake(awaken, onProgress),
  name: hasNames
    ? () =>
      after(0.9, () => name === "fail" ? refuse() : name === "cancel" ? "cancelled" : name === "yes" ? "named" : name)
    : undefined
})
