import type { AwakenedError } from "@awakened-fun/sdk"
import { NftWallet, Write } from "@awakened-fun/sdk/effect"
import * as Jobs from "@awakened-fun/sdk/effect/Jobs"
import type * as PromiseJobs from "@awakened-fun/sdk/Jobs"
import { assert } from "@effect/vitest"
import { DevnetTest } from "devnet/vitest/effect"
import { Effect } from "effect"
import {
  type Address,
  concat,
  encodeFunctionData,
  erc20Abi,
  getContractAddress,
  type Hex,
  keccak256,
  parseAbi
} from "viem"

import { nft as ape, usdc } from "../devnet/agentContracts.ts"
import erc8183 from "../devnet/contracts/erc-8183.json" with { type: "json" }
import { Local } from "../devnet/index.ts"
import { giveUsdc, holdNft, mistyped, other as worker, sent, usdcOf, withPeople } from "./clients.test-utils.ts"

const nft = { chainId: 1, ...ape } as const
const price = { token: usdc, amount: 25_000_000n } as const
const deliverable = keccak256("0x01")
const description = "Draw a banner"
const hour = 3_600_000
const adminAbi = parseAbi([
  "function initialize(address treasury, address admin)",
  "function setPaymentTokenAllowed(address token, bool status)"
])

const failure = <A, R>(effect: Effect.Effect<A, AwakenedError.AwakenedError, R>) =>
  Effect.map(Effect.flip(effect), ({ reason }) => reason)
const code = <A, R>(effect: Effect.Effect<A, AwakenedError.AwakenedError, R>) =>
  Effect.map(failure(effect), (reason) => reason.code)

// The authors' contract behind a proxy, as they deploy it, that takes USDC. The test's account is the client and has 100 USDC,
// `worker` the provider, and `judge` the evaluator.
const withEscrow = Effect.gen(function*() {
  const setup = yield* withPeople
  const { account, ethereum } = setup
  const admin = ethereum.accounts[7]!.address
  const deploy = Effect.fnUntraced(function*(data: Hex) {
    const nonce = yield* ethereum.use((client) => client.getTransactionCount({ address: admin }))
    yield* ethereum.send({ account: admin, data })

    return getContractAddress({ from: admin, nonce: BigInt(nonce) })
  })
  const code = yield* deploy(erc8183.bytecode as Hex)
  // A minimal proxy (ERC-1167): the contract refuses to be set up without one.
  const contract = yield* deploy(
    concat(["0x3d602d80600a3d3981f3363d3d373d3d3d363d73", code, "0x5af43d82803e903d91602b57fd5bf3"])
  )
  const administer = (functionName: "initialize" | "setPaymentTokenAllowed", args: readonly [Address, any]) =>
    ethereum.send({
      account: admin,
      to: contract,
      data: encodeFunctionData({ abi: adminAbi, functionName, args })
    })
  yield* administer("initialize", [admin, admin])
  yield* administer("setPaymentTokenAllowed", [usdc, true])
  yield* giveUsdc(account.address, 100_000_000n)
  const { timestamp } = yield* ethereum.use((client) => client.getBlock())
  const expires = new Date(Number(timestamp) * 1000 + 24 * hour)
  const judge = ethereum.accounts[5]!.address

  return {
    ...setup,
    contract,
    expires,
    judge,
    options: { contract, description, evaluator: judge, expires, provider: worker.address },
    later: (time: Date) =>
      ethereum.use(async (client) => {
        await client.setNextBlockTimestamp({ timestamp: BigInt(time.getTime() / 1000) })
        await client.mine({ blocks: 1 })
      })
  }
})

DevnetTest.layer(Local, { isolate: true })("Jobs", (it) => {
  it.effect("pays an agent for work the evaluator accepted", () =>
    Effect.gen(function*() {
      const { account, contract, expires, judge, layer, options, thirdLayer } = yield* withEscrow
      yield* holdNft(account.address)

      yield* Effect.gen(function*() {
        const agent = yield* NftWallet.getAddress({ nft })
        const via = NftWallet.via({ nft })
        yield* Write.send(NftWallet.create({ nft }))
        const { value: { jobId } } = yield* Write.send(
          Jobs.create({ ...options, provider: agent, providerAgentId: 7n })
        )
        const job = { contract, jobId }
        yield* Write.send(Jobs.setPrice({ ...job, price }), { via })
        const open = yield* Jobs.get(job)
        yield* Write.send(Jobs.fund({ ...job, price }))
        const held = yield* usdcOf(contract)
        yield* Write.send(Jobs.submit({ ...job, deliverable }), { via })
        const { status, submitted } = yield* Jobs.get(job)
        yield* Write.send(Jobs.complete(job)).pipe(Effect.provide(thirdLayer))
        const done = yield* Jobs.get(job)

        assert.deepStrictEqual(open, {
          chainId: 1,
          contract,
          jobId: 1n,
          status: "open",
          client: account.address,
          provider: agent,
          providerAgentId: 7n,
          evaluator: judge,
          price,
          description,
          expires,
          submitted: null,
          hook: null
        })
        assert.deepStrictEqual([held, status, submitted === null, done.status], [
          25_000_000n,
          "submitted",
          false,
          "completed"
        ])
        assert.deepStrictEqual(
          yield* Effect.all([usdcOf(agent), usdcOf(contract), usdcOf(account.address)]),
          [25_000_000n, 0n, 75_000_000n]
        )
      }).pipe(Effect.provide(layer))
    }))

  it.effect("gives the client the money back when the evaluator rejects the work, or the time is over", () =>
    Effect.gen(function*() {
      const { account, contract, expires, later, layer, options, otherLayer, thirdLayer } = yield* withEscrow

      yield* Effect.gen(function*() {
        const make = Effect.fnUntraced(function*() {
          const { value: { jobId } } = yield* Write.send(Jobs.create(options))
          yield* Write.send(Jobs.setPrice({ contract, jobId, price })).pipe(Effect.provide(otherLayer))
          yield* Write.send(Jobs.fund({ contract, jobId, price }))

          return { contract, jobId }
        })
        const [refused, idle, unanswered] = [yield* make(), yield* make(), yield* make()]
        const submit = (job: typeof refused) =>
          Write.send(Jobs.submit({ ...job, deliverable })).pipe(Effect.provide(otherLayer))
        yield* submit(refused)
        yield* submit(unanswered)
        yield* Write.send(Jobs.reject(refused)).pipe(Effect.provide(thirdLayer))
        const early = yield* failure(Write.send(Jobs.refund(idle)))
        yield* later(expires)
        yield* Write.send(Jobs.refund(idle)).pipe(Effect.provide(otherLayer))
        const inGrace = yield* failure(Write.send(Jobs.refund(unanswered)))
        yield* later(new Date(expires.getTime() + hour))
        yield* Write.send(Jobs.refund(unanswered))
        const statuses = yield* Effect.all([Jobs.get(refused), Jobs.get(idle), Jobs.get(unanswered)])

        assert.deepInclude(early, { code: "REFUND_TOO_EARLY", date: expires })
        assert.deepInclude(inGrace, { code: "REFUND_TOO_EARLY", date: new Date(expires.getTime() + hour) })
        assert.deepStrictEqual(statuses.map(({ status }) => status), ["rejected", "expired", "expired"])
        assert.deepStrictEqual(
          yield* Effect.all([usdcOf(account.address), usdcOf(contract), usdcOf(worker.address)]),
          [100_000_000n, 0n, 0n]
        )
      }).pipe(Effect.provide(layer))
    }))

  it.effect("approves the price and no more, and pays only the price the client agreed to", () =>
    Effect.gen(function*() {
      const { contract, layer, options, otherLayer, wallet } = yield* withEscrow

      yield* Effect.gen(function*() {
        const { value: { jobId } } = yield* Write.send(Jobs.create(options))
        const job = { contract, jobId }
        const unnamed = yield* failure(Write.send(Jobs.fund({ ...job, price })))
        yield* Write.send(Jobs.setPrice({ ...job, price: { ...price, amount: 90_000_000n } })).pipe(
          Effect.provide(otherLayer)
        )
        const before = sent(wallet.requests).length
        const raised = yield* failure(Write.send(Jobs.fund({ ...job, price })))
        const otherToken = yield* failure(
          Write.send(Jobs.fund({ ...job, price: { token: ape.address, amount: 90_000_000n } }))
        )
        const { calls } = yield* Write.prepare(Jobs.fund({ ...job, price: { ...price, amount: 90_000_000n } }))

        assert.deepInclude(unnamed, { code: "PRICE_CHANGED", token: null, amount: 0n })
        assert.deepInclude(raised, { code: "PRICE_CHANGED", token: usdc, amount: 90_000_000n })
        assert.deepInclude(otherToken, { code: "PRICE_CHANGED", token: usdc, amount: 90_000_000n })
        assert.strictEqual(sent(wallet.requests).length, before)
        assert.deepStrictEqual(calls.map(({ to }) => to), [usdc, contract])
        assert.strictEqual(
          calls[0]?.data,
          encodeFunctionData({ abi: erc20Abi, functionName: "approve", args: [contract, 90_000_000n] })
        )
      }).pipe(Effect.provide(layer))
    }))

  it.effect("lets a client choose the provider later, and takes work that costs nothing without a payment", () =>
    Effect.gen(function*() {
      const { account, contract, layer, options, otherLayer } = yield* withEscrow
      const { provider: _, ...open } = options

      const [first, second, status, choices] = yield* Effect.gen(function*() {
        const { value: [a, b] } = yield* Write.send([
          Jobs.create({ ...open, description: "First" }),
          Jobs.create({ ...open, description: "Second" })
        ])
        const job = { contract, jobId: b.jobId }
        const choices = yield* Effect.all([
          code(Write.send(Jobs.submit({ ...job, deliverable }))),
          code(Write.send(Jobs.setProvider({ ...job, provider: account.address }))),
          code(Write.send(Jobs.setProvider({ ...job, provider: options.evaluator })))
        ])
        yield* Write.send(Jobs.setProvider({ ...job, provider: worker.address }))
        const again = yield* code(Write.send(Jobs.setProvider({ ...job, provider: worker.address })))
        yield* Write.send(Jobs.submit({ ...job, deliverable })).pipe(Effect.provide(otherLayer))
        const { description: first } = yield* Jobs.get({ contract, jobId: a.jobId })
        const { description: second, status } = yield* Jobs.get(job)

        return [first, second, status, [...choices, again]] as const
      }).pipe(Effect.provide(layer))

      assert.deepStrictEqual([first, second, status], ["First", "Second", "submitted"])
      assert.deepStrictEqual(choices, ["JOB_NOT_READY", "INVALID_ARGUMENT", "INVALID_ARGUMENT", "JOB_NOT_READY"])
    }))

  it.effect("lets nobody do what is another's part, and nothing out of order", () =>
    Effect.gen(function*() {
      const { contract, expires, later, layer, options, otherLayer, thirdLayer } = yield* withEscrow

      yield* Effect.gen(function*() {
        const { value: { jobId } } = yield* Write.send(Jobs.create(options))
        const job = { contract, jobId }
        const as = (who: typeof otherLayer, write: Effect.Effect<unknown, AwakenedError.AwakenedError, any>) =>
          code(write as Effect.Effect<unknown, AwakenedError.AwakenedError>).pipe(Effect.provide(who))
        const send = <E extends AwakenedError.AwakenedError>(write: Write.Write<void, E>) => Write.send(write)
        const unpaid = [
          yield* as(layer, send(Jobs.setPrice({ ...job, price }))),
          yield* as(otherLayer, send(Jobs.fund({ ...job, price }))),
          yield* as(thirdLayer, send(Jobs.reject(job))),
          yield* as(thirdLayer, send(Jobs.complete(job)))
        ]
        yield* Write.send(Jobs.setPrice({ ...job, price })).pipe(Effect.provide(otherLayer))
        const unfunded = yield* as(otherLayer, send(Jobs.submit({ ...job, deliverable })))
        yield* Write.send(Jobs.fund({ ...job, price }))
        const paid = [
          yield* as(layer, send(Jobs.fund({ ...job, price }))),
          yield* as(layer, send(Jobs.reject(job))),
          yield* as(layer, send(Jobs.submit({ ...job, deliverable })))
        ]
        yield* later(expires)
        const late = yield* failure(Write.send(Jobs.submit({ ...job, deliverable }))).pipe(Effect.provide(otherLayer))
        yield* Write.send(Jobs.refund(job))
        const over = yield* as(layer, send(Jobs.refund(job)))

        assert.deepStrictEqual(unpaid, ["NOT_JOB_ROLE", "NOT_JOB_ROLE", "NOT_JOB_ROLE", "JOB_NOT_READY"])
        assert.deepStrictEqual(paid, ["JOB_NOT_READY", "NOT_JOB_ROLE", "NOT_JOB_ROLE"])
        assert.deepInclude(late, { code: "JOB_NOT_READY", status: "funded", isLate: true })
        assert.deepStrictEqual([unfunded, over], ["JOB_NOT_READY", "JOB_NOT_READY"])
      }).pipe(Effect.provide(layer))
    }))

  it.effect("warns when the client judges the work, and refuses a job the contract would not take", () =>
    Effect.gen(function*() {
      const { account, contract, expires, layer, options, otherLayer, wallet } = yield* withEscrow
      const { provider: _, ...open } = options
      const soon = new Date(expires.getTime() - 24 * hour + 300_000)

      yield* Effect.gen(function*() {
        const { warnings } = yield* Write.prepare(Jobs.create({ ...options, evaluator: account.address }))
        const refused = yield* Effect.forEach(
          [
            { ...options, provider: account.address },
            { ...options, evaluator: worker.address },
            { ...options, evaluator: `0x${"0".repeat(40)}` },
            { ...options, expires: soon },
            { ...options, expires: new Date(Number.NaN) },
            { ...options, hook: usdc },
            { ...options, evaluator: mistyped },
            { ...open, providerAgentId: 7n },
            { ...options, contract: usdc },
            { ...options, contract: worker.address }
          ] satisfies ReadonlyArray<PromiseJobs.create.Options>,
          (job) => code(Write.send(Jobs.create(job)))
        )
        const before = sent(wallet.requests).length
        const { value: { jobId } } = yield* Write.send(Jobs.create(options))
        const [wrongToken, missing, elsewhere] = yield* Effect.all([
          code(Write.send(Jobs.setPrice({ contract, jobId, price: { ...price, token: contract } }))),
          code(Jobs.get({ contract, jobId: jobId + 1n })),
          code(Jobs.get({ contract: usdc, jobId }))
        ]).pipe(Effect.provide(otherLayer))

        assert.deepStrictEqual(warnings.map((warning) => warning.code), ["EVALUATOR_IS_CLIENT"])
        assert.deepStrictEqual(refused, [
          ...Array(8).fill("INVALID_ARGUMENT"),
          "CONTRACT_NOT_DEPLOYED",
          "CONTRACT_NOT_DEPLOYED"
        ])
        assert.strictEqual(before, 0)
        assert.deepStrictEqual([wrongToken, missing, elsewhere], [
          "INVALID_ARGUMENT",
          "JOB_NOT_FOUND",
          "CONTRACT_NOT_DEPLOYED"
        ])
      }).pipe(Effect.provide(layer))
    }))
})
