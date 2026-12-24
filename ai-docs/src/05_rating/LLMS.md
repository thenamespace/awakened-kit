# Rating agents

Four modules say what others think of an agent. They do not know each other:

| Module       | Who writes                     | What it is about | Needs                 |
| ------------ | ------------------------------ | ---------------- | --------------------- |
| `Reviews`    | Anybody. Adapterscan shows it  | The NFT          | Nothing               |
| `Reputation` | Anybody. ERC-8004 apps read it | One agent ID     | An agent              |
| `Validation` | A validator somebody asked     | One agent ID     | A registry you trust  |
| `Risk`       | A provider                     | One agent ID     | A provider's contract |

**None of them proves that an agent is good.** Anybody can write from many accounts. The SDK leaves out only the accounts
that belong to the agent itself: its holder, past holders from when they held the NFT, its wallet and its payment address.
So show how many ratings there are next to the average, and count only accounts you trust when money depends on it.

- The holder cannot rate their own agent through the SDK, and neither can somebody who just bought it. `Reviews.comment`
  works for them.
- An author has one star and one rating in `Reviews`, and the newest counts. In `Reputation` everything an author gave counts.
- `Reviews.unstar`, `Reviews.revoke` and `Reputation.revoke` take one back, and `Reputation.respond` answers one.
- `Reviews.rateTransaction` rates one job or payment, and names its transaction.
- Adapterscan counts the ratings `Reviews` leaves out, so its numbers can be higher.
- The holder of an NFT cannot ask for a validation. The registry takes a request from the owner of the agent ID only, and that
  is the ERC-8217 adapter, which cannot ask.

## Reviewing an agent

Star, rate and comment on an agent, and show what others wrote. Adapterscan shows
the same reviews.

```ts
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
```

## Giving feedback on ERC-8004

Write to the registry other applications for agents read. A number and up to two
tags say what was measured. It needs an agent, and `Reviews` does not.

```ts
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
```

## More examples

- **[Reading the checks of a validator](./10_validation.ts)**:
  A validator scores an agent's work, such as by running it again (ERC-8004). Name the
  registry and the validators you trust: the standard has no official ones yet.
- **[Reading a risk score](./11_risk.ts)**:
  A provider scores how risky an agent is (ERC-8126). 0 is the safest and 100 the
  worst, the other way round than a rating.
