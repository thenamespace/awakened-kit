import * as Arr from "effect/Array"

import type * as Sale from "../../Sale.ts"

type Facts = Omit<Sale.Report, "warnings"> & {
  /** What could not be read, in words. */
  readonly unread: ReadonlyArray<string>
}

/**
 * What a buyer should know before they pay.
 *
 * @internal
 */
export const warningsOf = (
  { agentIds, comesWith, staysWithSeller, unread, wallet }: Facts
): ReadonlyArray<Sale.Warning> => {
  const { exposure, lockedUntil } = wallet
  const holdsTokens = comesWith.tokens.length > 0
  const isEmpty = comesWith.native === BigInt(0) && !holdsTokens && comesWith.nfts.length === 0
  const until = lockedUntil?.toISOString()
  const warnings: Readonly<Record<Sale.WarningCode, false | string>> = {
    WALLET_NOT_LOCKED: until === undefined && !isEmpty
      && "The NFT's wallet is not locked, so the seller can empty it until the moment of the sale.",
    WALLET_NOT_FULLY_LOCKED: until !== undefined && holdsTokens
      && "The NFT's wallet is locked, and tokens such as USDC can still leave it with a signature.",
    ALLOWANCES_OPEN: exposure.allowances.length + exposure.nfts.length + exposure.operators.length > 0
      && "Others may take from the NFT's wallet, before and after the sale.",
    LOCKED_AFTER_SALE: until !== undefined && `The buyer cannot use the NFT's wallet until ${until}.`,
    PAYMENT_ADDRESS_STAYS: staysWithSeller.paymentAddresses.length > 0
      && `The agent is still paid at ${Arr.join(staysWithSeller.paymentAddresses, ", ")} after the sale.`,
    FILE_HOSTED_BY_SELLER: staysWithSeller.fileUrl !== null
      && "Whoever runs the server of the agent's file decides what the agent says it is.",
    NAME_BELONGS_TO_ISSUER: staysWithSeller.ensName !== null
      && `Whoever gave the agent the name ${staysWithSeller.ensName} decides whether it moves to the buyer.`,
    SECOND_AGENT: agentIds.length > 1 && `The NFT has ${agentIds.length} agents, and all of them are sold.`,
    NOT_COMPLETE: unread.length > 0 && `This could not be read: ${Arr.join(unread, ", ")}.`
  }

  return Arr.flatMap(
    Object.entries(warnings) as ReadonlyArray<[Sale.WarningCode, false | string]>,
    ([code, message]) => message === false ? [] : [{ code, message }]
  )
}
