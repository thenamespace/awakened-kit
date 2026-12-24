/// <reference types="vite/client" />
import {
  AgentFile,
  Awakened,
  Deployments,
  Identity,
  type Nft,
  NftWallet,
  Payments,
  Plan,
  Write
} from "@awakened-fun/sdk"
import { assert } from "@effect/vitest"
import { DevnetTest } from "devnet/vitest/effect"
import { Effect } from "effect"
import { createWalletClient, encodeFunctionData, http, type LocalAccount, parseAbi } from "viem"
import { generatePrivateKey } from "viem/accounts"
import { namehash } from "viem/ens"

import { ensName, nft as ape } from "../devnet/agentContracts.ts"
import { Local } from "../devnet/index.ts"
import { giveUsdc, holdNft, other, spender, withWallet } from "./clients.test-utils.ts"

/** What every example exports: its program, run with a client, an NFT and what else it asks for. */
interface Example {
  readonly program: (...args: ReadonlyArray<unknown>) => Promise<unknown>
}

interface People {
  /** The client of the NFT's holder. */
  readonly holder: Awakened.Awakened
  /** The client of somebody who has nothing to do with the NFT. */
  readonly stranger: Awakened.Awakened
  /** The holder's browser wallet, as EIP-1193. */
  readonly provider: unknown
}

interface Setup {
  /** The NFT has an agent with a payment address before the example runs. */
  readonly agent?: true
  /** What the program is called with: the holder's client and the NFT by default. */
  readonly args?: (people: People) => ReadonlyArray<unknown>
  /** What the local chain lacks. The example is only type-checked. */
  readonly requires?: string
}

const nft: Nft.Nft = { chainId: 1, ...ape }

const examples = import.meta.glob<Example>("../../../../ai-docs/src/**/[0-9]*.ts", { eager: true })

const setups: Readonly<Record<string, Setup>> = {
  "01_getting-started/01_making-a-client.ts": { args: ({ provider }) => [provider] },
  "01_getting-started/02_reading-an-agent.ts": { agent: true },
  "01_getting-started/11_from-viem.ts": { args: () => [generatePrivateKey()] },
  "01_getting-started/14_testnet.ts": { args: ({ provider }) => [provider] },
  "01_getting-started/15_finishing-an-agent.ts": { args: ({ holder }) => [holder, nft, file] },
  "02_finding-and-checking/02_finding.ts": { requires: "an indexer that searches" },
  "02_finding-and-checking/03_verifying.ts": { agent: true },
  "02_finding-and-checking/10_file-and-servers.ts": { agent: true },
  "02_finding-and-checking/11_following.ts": { agent: true },
  "03_setting-up/02_own-ens-name.ts": { args: ({ holder }) => [holder, nft, ensName.name] },
  "03_setting-up/03_issuing-names.ts": { agent: true },
  "03_setting-up/10_name-server.ts": { requires: "a request a browser signed" },
  "03_setting-up/12_changing-an-agent.ts": { args: ({ holder }) => [holder, nft, spender] },
  "04_wallet/01_sending.ts": { args: ({ holder }) => [holder, nft, spender] },
  "04_wallet/10_sponsoring.ts": { requires: "a bundler" },
  "04_wallet/12_agent-key.ts": { args: ({ holder }) => [holder, nft, spender] },
  "04_wallet/13_budget.ts": { requires: "a wallet with ERC-7715" },
  "05_rating/01_reviews.ts": { args: ({ stranger }) => [stranger, nft] },
  "05_rating/02_reputation.ts": { agent: true, args: ({ stranger }) => [stranger, nft] },
  "05_rating/10_validation.ts": { requires: "a validation registry" },
  "05_rating/11_risk.ts": { requires: "a provider's contract" },
  "06_payments/01_paying.ts": { requires: "a server that sells" },
  "06_payments/02_getting-paid.ts": { agent: true },
  "06_payments/10_payee.ts": { requires: "a server that sells" },
  "07_selling/02_selling.ts": { requires: "OpenSea" },
  "07_selling/03_buying.ts": { requires: "somebody's listing" },
  "08_working/02_jobs.ts": { requires: "a job contract" },
  "08_working/03_skills.ts": { requires: "a skill contract" },
  "09_writes/10_own-calls.ts": { args: ({ holder }) => [holder, nft, spender] }
}

const file = AgentFile.make({ name: "Momo", description: "Plays chess.", image: "https://example.com/momo.png" })

// Somebody who holds the ape, with money in its wallet, and the ENS name the examples write to.
const withHolder = Effect.gen(function*() {
  const { ethereum, options, wallet, account } = yield* withWallet()
  yield* holdNft(account.address)
  yield* ethereum.setBalance({ address: other.address, value: 10n ** 18n })
  yield* ethereum.setBalance({ address: ensName.owner, value: 10n ** 18n })
  yield* ethereum.use((client) => client.impersonateAccount({ address: ensName.owner }))
  yield* ethereum.send({
    account: ensName.owner,
    to: Deployments.ethereum.contracts.ensRegistry,
    data: encodeFunctionData({
      abi: parseAbi(["function setOwner(bytes32 node, address owner)"]),
      functionName: "setOwner",
      args: [namehash(ensName.name), account.address]
    })
  })

  const clientOf = (signer: LocalAccount) =>
    Awakened.make({
      ...options,
      storage: Plan.memoryStorage(),
      wallet: createWalletClient({ account: signer, chain: ethereum.chain, transport: http(ethereum.rpcUrl) })
    })

  const holder = Awakened.make({ ...options, storage: Plan.memoryStorage(), wallet: wallet.client })
  const nftWallet = yield* Effect.promise(() => NftWallet.getAddress(holder, { nft }))
  yield* ethereum.setBalance({ address: nftWallet, value: 10n ** 18n })
  yield* giveUsdc(nftWallet, 5_000_000n)

  return {
    holder,
    stranger: clientOf(other),
    provider: wallet.provider
  }
})

DevnetTest.layer(Local, { isolate: true })("AI docs examples", (it) => {
  it.effect("finds the examples", () => Effect.sync(() => assert.isAbove(Object.keys(examples).length, 30)))

  for (const [path, example] of Object.entries(examples)) {
    const name = path.replace("../../../../ai-docs/src/", "")
    const { agent, args = ({ holder }: People) => [holder, nft], requires } = setups[name] ?? {}

    it.effect.skipIf(requires !== undefined)(
      `runs ${name}${requires === undefined ? "" : ` (needs ${requires})`}`,
      () =>
        Effect.gen(function*() {
          const people = yield* withHolder
          const awaken = [Identity.register({ nft, file }), Payments.set({ nft })] as const
          if (agent) yield* Effect.promise(() => Write.send(people.holder, awaken))

          assert.isDefined(yield* Effect.promise(() => example.program(...args(people))))
        })
    )
  }
})
