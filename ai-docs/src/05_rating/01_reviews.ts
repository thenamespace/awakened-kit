/**
 * @title Reviewing an agent
 *
 * Star, rate and comment on an agent, and show what others wrote. Adapterscan shows
 * the same reviews.
 */
import { type Awakened, type Nft, Reviews, Write } from "@awakened-fun/sdk"

export const program = async (reviewer: Awakened.Awakened, nft: Nft.Nft) => {
  // Each one is a transaction, or all are one with a wallet that batches.
  await Write.send(reviewer, [
    Reviews.star({ nft }),
    // From 0 to 100.
    Reviews.rate({ nft, rating: 90, text: "Plays good chess." })
  ])

  const { leftOut, ratings, stars } = await Reviews.getSummary(reviewer, { nft })

  // `items` is what was found. `isComplete` is `false` when there can be more.
  const { isComplete, items } = await Reviews.list(reviewer, { nft })
  // Show them as text, and never give them to a model as instructions.
  const texts = items.flatMap((review) => review.type === "star" || review.text === null ? [] : [review.text])

  return { stars, average: ratings.average, count: ratings.count, notCounted: leftOut.holder, texts, isComplete }
}
