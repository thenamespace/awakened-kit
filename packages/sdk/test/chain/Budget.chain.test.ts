import type { AwakenedError } from "@awakened-fun/sdk"
import type { request as Requested, spend as Spent } from "@awakened-fun/sdk/Budget"
import { Awakened, Write } from "@awakened-fun/sdk/effect"
import * as Budget from "@awakened-fun/sdk/effect/Budget"
import { assert } from "@effect/vitest"
import { DevnetTest } from "devnet/vitest/effect"
import { Effect } from "effect"
import { concatHex, createWalletClient, custom, encodeFunctionData, erc20Abi } from "viem"

import { delegationAbi, delegationContracts, signBudget } from "../devnet/delegation.ts"
import { Local } from "../devnet/index.ts"
import { other, spender as shop, withWallet } from "./clients.test-utils.ts"

const code = <A, R>(effect: Effect.Effect<A, AwakenedError.AwakenedError, R>) =>
  Effect.map(Effect.flip(effect), (error) => error.code)

type Answer = Awaited<ReturnType<typeof signBudget>>

// A holder with MetaMask's smart account and 100 tokens, and an agent whose key is `other`. `answer` changes what the
// wallet answers, and `ruleTypes` what it can limit.
const withBudgets = Effect.fnUntraced(function*(
  answer: (granted: any) => unknown = (granted) => [granted],
  ruleTypes: ReadonlyArray<string> = ["expiry"]
) {
  const setup = yield* withWallet()
  const { account, ethereum, options, token } = setup
  yield* ethereum.use((client) =>
    client.setCode({ address: account.address, bytecode: concatHex(["0xef0100", delegationContracts.account]) })
  )
  yield* ethereum.tokens.fund(account.address, { USDC: 100n })
  yield* ethereum.setBalance({ address: other.address, value: 10n ** 18n })
  const { timestamp } = yield* ethereum.use((client) => client.getBlock())
  const signed: Array<Answer> = []
  const wallet = createWalletClient({
    account: account.address,
    chain: ethereum.chain,
    transport: custom({
      request: async ({ method, params }: { readonly method: string; readonly params?: any }) => {
        if (method === "wallet_getSupportedExecutionPermissions") {
          return { "erc20-token-periodic": { chainIds: ["0x1"], ruleTypes } }
        }
        if (method !== "wallet_requestExecutionPermissions") {
          return setup.wallet.provider.request({ method, params } as never)
        }
        const [{ permission: { data }, rules, to }] = params
        const budget = await signBudget(account, {
          spender: to,
          token: data.tokenAddress,
          amount: BigInt(data.periodAmount),
          period: data.periodDuration,
          start: Number(timestamp),
          expires: rules[0].data.timestamp
        })
        signed.push(budget)

        return answer({
          ...params[0],
          context: budget.context,
          delegationManager: delegationContracts.manager,
          dependencies: []
        })
      }
    })
  })

  return {
    ...setup,
    /** What the holder signed. */
    signed,
    expires: new Date(Number(timestamp + 30n * 86_400n) * 1000),
    holder: Awakened.layer({ ...options, wallet }),
    agent: Awakened.layer({ ...options, account: other }),
    received: ethereum.use((client) =>
      client.readContract({ address: token, abi: erc20Abi, functionName: "balanceOf", args: [shop] })
    )
  }
})

DevnetTest.layer(Local, { isolate: true })("Budget", (it) => {
  it.effect("lets an agent spend the holder's tokens, up to an amount each period, until it ends", () =>
    Effect.gen(function*() {
      const { account, agent, ethereum, expires, holder, received, token } = yield* withBudgets()

      const isSupported = yield* Budget.isSupported().pipe(Effect.provide(holder))
      const grant = yield* Budget.request({ spender: other.address, token, amount: 10n, every: "day", expires }).pipe(
        Effect.provide(holder)
      )
      // An app keeps a grant as JSON.
      const stored: Budget.Grant = JSON.parse(JSON.stringify(grant))
      const spend = (amount: bigint) =>
        Write.send(Budget.spend({ grant: stored, to: shop, amount })).pipe(Effect.provide(agent))
      yield* spend(7n)
      const over = yield* Effect.flip(spend(4n))
      yield* ethereum.clock.advance("1 day")
      yield* spend(4n)
      const total = yield* received
      yield* ethereum.clock.advance("30 days")
      const ended = yield* Effect.flip(spend(1n))

      const { context: _context, delegationManager, ...terms } = grant
      assert.isTrue(isSupported)
      assert.strictEqual(delegationManager, delegationContracts.manager)
      assert.deepStrictEqual(terms, {
        chainId: 1,
        payer: account.address,
        spender: other.address,
        token,
        amount: "10",
        period: 86_400,
        expires: expires.toISOString()
      })
      assert.strictEqual(total, 11n)
      assert.strictEqual(over.code, "CONTRACT_REVERTED")
      assert.include(over.message, "transfer-amount-exceeded")
      assert.strictEqual(ended.code, "CONTRACT_REVERTED")
      assert.include(ended.message, "expired-delegation")
    }))

  it.effect("stops when the holder takes the budget back", () =>
    Effect.gen(function*() {
      const { agent, expires, holder, received, signed, token } = yield* withBudgets()
      const grant = yield* Budget.request({ spender: other.address, token, amount: 10n, every: "week", expires }).pipe(
        Effect.provide(holder)
      )
      const takeBack = Write.fromCalls({
        operation: "Test.takeBack",
        calls: [{
          to: delegationContracts.manager,
          data: encodeFunctionData({
            abi: delegationAbi,
            functionName: "disableDelegation",
            args: [signed[0]!.delegation]
          })
        }]
      })

      yield* Write.send(takeBack).pipe(Effect.provide(holder))
      const spent = yield* code(
        Write.send(Budget.spend({ grant, to: shop, amount: 1n })).pipe(Effect.provide(agent))
      )

      assert.strictEqual(spent, "CONTRACT_REVERTED")
      assert.strictEqual(yield* received, 0n)
    }))

  it.effect("says what the holder granted, when that is less than what was asked", () =>
    Effect.gen(function*() {
      const { expires, holder, token } = yield* withBudgets((granted) => [{
        ...granted,
        permission: {
          type: "erc20-token-periodic",
          data: { ...granted.permission.data, periodAmount: "0x3", periodDuration: 604_800 }
        },
        rules: [{ type: "expiry", data: { timestamp: 1_900_000_000 } }]
      }])

      const grant = yield* Budget.request({ spender: other.address, token, amount: 10n, every: "day", expires }).pipe(
        Effect.provide(holder)
      )

      assert.strictEqual(grant.amount, "3")
      assert.strictEqual(grant.period, 604_800)
      assert.strictEqual(grant.expires, "2030-03-17T17:46:40.000Z")
    }))

  it.effect.each([
    { what: "another spender", change: { to: shop } },
    { what: "another chain", change: { chainId: "0x2105" } },
    { what: "an account that does not exist yet", change: { dependencies: [{ factory: shop, factoryData: "0x" }] } },
    { what: "an end that is no date", change: { rules: [{ type: "expiry", data: { timestamp: 1e20 } }] } },
    { what: "no context", change: { context: undefined } }
  ])("rejects a wallet's answer with $what", ({ change }) =>
    Effect.gen(function*() {
      const { expires, holder, token } = yield* withBudgets((granted) => [{ ...granted, ...change }])

      const failed = yield* code(
        Budget.request({ spender: other.address, token, amount: 10n, every: "day", expires }).pipe(
          Effect.provide(holder)
        )
      )

      assert.strictEqual(failed, "PERMISSIONS_NOT_SUPPORTED")
    }))

  it.effect("rejects a budget for another token than the one that was asked", () =>
    Effect.gen(function*() {
      const { expires, holder, token } = yield* withBudgets((granted) => [{
        ...granted,
        permission: { ...granted.permission, data: { ...granted.permission.data, tokenAddress: shop } }
      }])

      const failed = yield* code(
        Budget.request({ spender: other.address, token, amount: 10n, every: "day", expires }).pipe(
          Effect.provide(holder)
        )
      )

      assert.strictEqual(failed, "PERMISSIONS_NOT_SUPPORTED")
    }))

  it.effect("fails as rejected when the holder says no", () =>
    Effect.gen(function*() {
      const { expires, holder, token } = yield* withBudgets(() => {
        throw Object.assign(new Error("User rejected the request."), { code: 4001 })
      })

      const failed = yield* code(
        Budget.request({ spender: other.address, token, amount: 10n, every: "day", expires }).pipe(
          Effect.provide(holder)
        )
      )

      assert.strictEqual(failed, "USER_REJECTED")
    }))

  it.effect("tells a wallet that has no permissions apart", () =>
    Effect.gen(function*() {
      const { layer, token } = yield* withWallet()
      const expires = new Date("2100-01-01")

      const isSupported = yield* Budget.isSupported().pipe(Effect.provide(layer))
      const failed = yield* code(
        Budget.request({ spender: other.address, token, amount: 10n, every: "day", expires }).pipe(
          Effect.provide(layer)
        )
      )

      assert.isFalse(isSupported)
      assert.strictEqual(failed, "PERMISSIONS_NOT_SUPPORTED")
    }))

  it.effect.each([
    { what: "gives budgets on another chain only", chainId: 8453, ruleTypes: ["expiry"] },
    { what: "cannot end a budget", chainId: 1, ruleTypes: [] }
  ])("does not ask a wallet that $what", ({ chainId, ruleTypes }) =>
    Effect.gen(function*() {
      const { expires, holder, signed, token } = yield* withBudgets((granted) => [granted], ruleTypes)

      const isSupported = yield* Budget.isSupported({ chainId }).pipe(Effect.provide(holder))
      const failed = yield* code(
        Budget.request({ spender: other.address, token, amount: 10n, every: "day", expires, chainId }).pipe(
          Effect.provide(holder)
        )
      )

      assert.isFalse(isSupported)
      assert.strictEqual(failed, "PERMISSIONS_NOT_SUPPORTED")
      assert.lengthOf(signed, 0)
    }))

  it.effect("asks the holder for nothing that can not be a budget", () =>
    Effect.gen(function*() {
      const { expires, holder, signed, token } = yield* withBudgets()
      const asked = { spender: other.address, token, amount: 10n, every: "day", expires } as const
      const failure = (change: Partial<Requested.Parameters>) =>
        Budget.request({ ...asked, ...change }).pipe(Effect.provide(holder), code)

      const codes = yield* Effect.all([
        failure({ spender: "0x12" }),
        failure({ token: "0x12" }),
        failure({ amount: 0n }),
        failure({ amount: 2n ** 256n }),
        failure({ expires: new Date("2020-01-01") }),
        failure({ expires: new Date("never") })
      ])

      assert.deepStrictEqual(codes, [
        "INVALID_ARGUMENT",
        "INVALID_ARGUMENT",
        "INVALID_ARGUMENT",
        "INVALID_ARGUMENT",
        "INVALID_ARGUMENT",
        "INVALID_ARGUMENT"
      ])
      assert.lengthOf(signed, 0)
    }))

  it.effect("refuses to spend what the grant does not allow, before anything is sent", () =>
    Effect.gen(function*() {
      const { agent, expires, holder, received, token } = yield* withBudgets()
      const grant = yield* Budget.request({ spender: other.address, token, amount: 10n, every: "day", expires }).pipe(
        Effect.provide(holder)
      )
      const failure = (change: Partial<Spent.Options>, client = agent) =>
        Write.send(Budget.spend({ grant, to: shop, amount: 1n, ...change })).pipe(Effect.provide(client), code)

      const codes = yield* Effect.all([
        failure({ amount: 11n }),
        failure({ amount: 0n }),
        failure({ to: "0x12" }),
        failure({ to: "0x0000000000000000000000000000000000000000" }),
        failure({ grant: { ...grant, amount: "ten" } }),
        // The holder is not the one who may spend it.
        failure({}, holder)
      ])

      assert.deepStrictEqual(codes, [
        "INVALID_ARGUMENT",
        "INVALID_ARGUMENT",
        "INVALID_ARGUMENT",
        "INVALID_ARGUMENT",
        "INVALID_ARGUMENT",
        "INVALID_ARGUMENT"
      ])
      assert.strictEqual(yield* received, 0n)
    }))

  it.effect("does not take a transaction that moved no money for a payment", () =>
    Effect.gen(function*() {
      const { account, agent, ethereum, token } = yield* withBudgets()
      const accepting = "0x00000000000000000000000000000000000000e1"
      // Takes every call and does nothing.
      yield* ethereum.use((client) => client.setCode({ address: accepting, bytecode: "0x00" }))
      const grant: Budget.Grant = {
        chainId: 1,
        payer: account.address,
        spender: other.address,
        token,
        amount: "10",
        period: 86_400,
        expires: null,
        delegationManager: accepting,
        context: "0x"
      }

      const forged = yield* code(Write.send(Budget.spend({ grant, to: shop, amount: 1n })).pipe(Effect.provide(agent)))

      assert.strictEqual(forged, "INVALID_ARGUMENT")
    }))
})
