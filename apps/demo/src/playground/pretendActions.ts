import type { Actions } from "@awakened-fun/widget"

/** What the pretend wallet and the pretend server say. */
export interface Answers {
  readonly connect: "yes" | "fail"
  readonly awaken: "yes" | "cancel" | "fail" | "wait"
  readonly name: "yes" | "taken" | "cancel" | "fail"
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
  throw new Error("The pretend wallet was told to fail.")
}

/** Actions that send nothing anywhere: no wallet, no transaction and no name. */
export const pretendActions = ({ awaken, connect, hasNames, name }: Answers): Actions.Actions => ({
  connect: () => after(0.7, () => connect === "fail" ? refuse() : undefined),
  awaken: () =>
    after(awaken === "wait" ? 3600 : 1.1, () =>
      awaken === "fail" ? refuse() : awaken === "cancel" ? "cancelled" : {
        agentId: "22791",
        wallet: "0x1f0A4c3b2D5E6f708192A3b4C5d6E7f8091a2B3c"
      }),
  name: hasNames
    ? () =>
      after(
        0.9,
        () => name === "fail" ? refuse() : name === "cancel" ? "cancelled" : name === "taken" ? "taken" : "named"
      )
    : undefined
})
