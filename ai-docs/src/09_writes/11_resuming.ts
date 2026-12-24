/**
 * @title Going on after the page was closed
 *
 * Find sends that did not finish, and finish them. What was sent already is not sent
 * again.
 */
import { type Awakened, Write } from "@awakened-fun/sdk"

export const program = async (awakened: Awakened.Awakened) => {
  // Make the client with `storage: Plan.localStorage()`. The default storage forgets
  // everything when the page is closed.
  const unfinished = await Write.listProgress(awakened, { status: "pending" })

  const finished: Array<string> = []
  for (const progress of unfinished) {
    // A transaction the RPC does not know can still be on its way, so this waits for
    // it and fails with `ReceiptTimeout`. Pass `ifMissing: "resend"` only when you know
    // that it can never land.
    const { plan } = await Write.resume(awakened, progress)
    finished.push(plan.operation)
  }

  return finished
}
