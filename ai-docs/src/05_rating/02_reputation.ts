/**
 * @title Giving feedback on ERC-8004
 *
 * Write to the registry other applications for agents read. A number and up to two
 * tags say what was measured. It needs an agent, and `Reviews` does not.
 */
import { type Awakened, type Nft, Reputation, Write } from "@awakened-fun/sdk"

export const program = async (reviewer: Awakened.Awakened, nft: Nft.Nft) => {
  // 99.77 % uptime: a whole number, and how many of its digits are decimals.
  await Write.send(reviewer, Reputation.give({ nft, value: 9977n, decimals: 2, tags: ["uptime"] }))

  // Pass the tags. Without them the average mixes things that do not belong together.
  const { average, count } = await Reputation.getSummary(reviewer, { nft, tags: ["uptime"] })

  // Only from accounts you trust. That is the only real help against one person with
  // many accounts.
  const { items } = await Reputation.list(reviewer, {
    nft,
    authors: reviewer.account === undefined ? [] : [reviewer.account]
  })

  return { average, count, own: items.length }
}
