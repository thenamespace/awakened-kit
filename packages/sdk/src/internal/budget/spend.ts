import * as Effect from "effect/Effect"
import {
  type Address,
  encodeFunctionData,
  encodePacked,
  erc20Abi,
  isAddress,
  isAddressEqual,
  parseEventLogs,
  zeroAddress,
  zeroHash
} from "viem"

import type * as Budget from "../../Budget.ts"
import * as InputError from "../../InputError.ts"
import type * as Write from "../../Write.ts"
import { delegationManagerAbi } from "../abis.ts"
import { make as makePlan } from "../plan/plan.ts"
import { make as makeWrite } from "../write/write.ts"
import { decodeGrant } from "./grant.ts"

const operation = "Budget.spend"

// One call that reverts when it fails (ERC-7579).
const singleCall = zeroHash

/** @internal */
export const spend = (options: Budget.spend.Options): Write.Write<void, Budget.spend.ErrorType> => {
  const { amount, to } = options
  const invalid = (argument: string, input: unknown, detail?: string, cause?: unknown) =>
    new InputError.InputError({
      reason: new InputError.InvalidArgument({ argument, input, detail, cause }),
      operation
    })

  return makeWrite<void, Budget.spend.ErrorType>({
    operation,
    options,
    plan: Effect.fnUntraced(function*({ account, sender }) {
      const grant = yield* decodeGrant(options.grant).pipe(
        Effect.mapError((cause) => invalid("grant", options.grant, "it is not what `Budget.request` returned", cause))
      )
      const { chainId, context, delegationManager, payer, spender, token } = grant
      if (!isAddress(to) || isAddressEqual(to, zeroAddress)) return yield* invalid("to", to)
      if (amount <= BigInt(0)) return yield* invalid("amount", amount, "it is more than 0")
      if (amount > BigInt(grant.amount)) {
        return yield* invalid("amount", amount, `the budget is ${grant.amount} each period`)
      }
      const from: Address | undefined = yield* sender(chainId)
      if (from !== undefined && !isAddressEqual(from, spender)) {
        return yield* invalid("grant", options.grant, `only ${spender} can spend it, not ${from}`)
      }

      const transfer = encodeFunctionData({ abi: erc20Abi, functionName: "transfer", args: [to, amount] })

      return makePlan({
        operation,
        chainId,
        account,
        steps: [{
          id: "spendBudget",
          description: `Send ${amount} units of ${token} from ${payer} to ${to}`,
          calls: [{
            to: delegationManager,
            data: encodeFunctionData({
              abi: delegationManagerAbi,
              functionName: "redeemDelegations",
              args: [
                [context],
                [singleCall],
                [encodePacked(["address", "uint256", "bytes"], [token, BigInt(0), transfer])]
              ]
            }),
            value: BigInt(0)
          }]
        }]
      })
    }),
    value: () => undefined,
    // A grant names its own contract, and one that is made up can take the call and do nothing.
    confirmed: Effect.fnUntraced(function*({ receipts }) {
      const { grant, to } = options
      const isPaid = parseEventLogs({
        abi: erc20Abi,
        eventName: "Transfer",
        logs: receipts.flatMap(({ logs }) => logs)
      }).some(({ address, args }) =>
        isAddressEqual(address, grant.token) && isAddressEqual(args.from, grant.payer) && isAddressEqual(args.to, to)
        && args.value > BigInt(0)
      )
      if (!isPaid) return yield* invalid("grant", grant, "the transaction was sent, and its contract moved no tokens")
    })
  })
}
