/**
 * @title Giving an agent a spending limit
 *
 * The holder allows an amount each period, once, in their own wallet (ERC-7715). The
 * agent then spends from it with its own key (ERC-7710).
 */
import { Awakened, Write } from "@awakened-fun/sdk"
import * as Budget from "@awakened-fun/sdk/Budget"
import type { Address, LocalAccount } from "viem"
import { base } from "viem/chains"

const usdc = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"

export const program = async (awakened: Awakened.Awakened, agentAccount: LocalAccount, shop: Address) => {
  // Few wallets can do it, so ask before you show the button.
  if (!(await Budget.isSupported(awakened))) return null

  const grant = await Budget.request(awakened, {
    spender: agentAccount.address,
    token: usdc,
    amount: 10_000_000n,
    every: "day",
    expires: new Date("2027-06-01")
  })

  // On the agent's side. `grant` is plain JSON: store it. The holder can change the
  // amount in the wallet, so read it from `grant` and not from what you asked for.
  const agent = Awakened.make({ chain: base, account: agentAccount })

  return await Write.send(agent, Budget.spend({ grant, to: shop, amount: 2_000_000n }))
}
