import { X402 as PromiseX402 } from "@awakened-fun/sdk"
import { Identity, Payments, Write, X402 } from "@awakened-fun/sdk/effect"
import { assert } from "@effect/vitest"
import { Devnet } from "devnet/effect"
import { DevnetTest } from "devnet/vitest/effect"
import { Effect } from "effect"
import { type Address, keccak256, toFunctionSelector, toHex } from "viem"

import { usdc } from "../devnet/agentContracts.ts"
import { Local } from "../devnet/index.ts"
import { holdNft, other, spender as treasury, usdcOf } from "./clients.test-utils.ts"
import {
  agentId,
  answers,
  contracts,
  failure,
  limit,
  nft,
  openShop,
  signatures,
  url,
  useServer,
  withFacilitator,
  withSeller
} from "./x402.test-utils.ts"

const usdcOnBase = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"
const day = 86_400_000
const inDays = (days: number) => new Date(Date.now() + days * day)

useServer()

DevnetTest.layer(Local, { isolate: true })("X402.requirePayment", (it) => {
  it.effect("asks in the token's own words, for the agent's payment address, so a payer can check and pay", () =>
    Effect.gen(function*() {
      const { layer, payTo, settle } = yield* withSeller()

      const { receipt, required } = yield* Effect.gen(function*() {
        const charge = yield* X402.requirePayment({ url, price: limit, nft, description: "Data" })
        openShop(
          charge.required.accepts,
          async (payment) => answers({ success: true, transaction: await settle(payment) })
        )

        return { ...charge, ...yield* X402.fetch({ url, limit, payee: "verified" }) }
      }).pipe(Effect.provide(layer))

      assert.deepStrictEqual(required, {
        x402Version: 2,
        resource: { url, description: "Data" },
        accepts: [{
          scheme: "exact",
          network: "eip155:1",
          amount: "100000",
          asset: usdc,
          payTo,
          maxTimeoutSeconds: 60,
          extra: {
            name: "USD Coin",
            version: "2",
            erc8004: { registry: `eip155:1:${contracts.identityRegistry}`, agentId: `${agentId}`, delegation: null }
          }
        }]
      })
      assert.strictEqual(receipt?.payee.outcome, "verified-wallet")
      assert.strictEqual(yield* usdcOf(payTo), 100_000n)
    }))

  it.effect("refuses what nobody could pay", () =>
    Effect.gen(function*() {
      const { account, layer } = yield* withFacilitator
      yield* holdNft(account.address)

      const codes = yield* Effect.gen(function*() {
        const ask = (options: Partial<PromiseX402.requirePayment.Parameters>) =>
          Effect.map(failure(X402.requirePayment({ url, price: limit, ...options })), ({ code }) => code)
        const nobody = yield* ask({})
        const noAgent = yield* ask({ nft })
        yield* Write.send(Identity.register({ nft, fileUrl: "" }))

        return {
          nobody,
          noAgent,
          noPaymentAddress: yield* ask({ nft }),
          otherToken: yield* ask({ payTo: treasury, price: { ...limit, token: nft.address } }),
          noTime: yield* ask({ payTo: treasury, maxTimeoutSeconds: 0.5 }),
          payable: yield* Effect.map(X402.requirePayment({ url, price: limit, payTo: treasury }), () => "ok"),
          notPayable: yield* Effect.andThen(withoutPayments, ask({ payTo: treasury }))
        }
      }).pipe(Effect.provide(layer))

      assert.deepStrictEqual(codes, {
        nobody: "INVALID_ARGUMENT",
        noAgent: "NOT_REGISTERED",
        noPaymentAddress: "NO_PAYMENT_ADDRESS",
        otherToken: "TOKEN_NOT_PAYABLE",
        noTime: "INVALID_ARGUMENT",
        payable: "ok",
        notPayable: "TOKEN_NOT_PAYABLE"
      })
    }))

  it.effect("asks for no money on another chain at the address of a contract, which is not there", () =>
    Effect.gen(function*() {
      const { account, ethereum, layer } = yield* withSeller()

      const codes = yield* Effect.gen(function*() {
        const ask = (options: Partial<PromiseX402.requirePayment.Parameters>) =>
          Effect.map(
            failure(
              X402.requirePayment({ url, price: { token: usdcOnBase, amount: 1n, chainId: 8453 }, nft, ...options })
            ),
            ({ code }) => code
          )
        const nftWallet = yield* ask({})
        const given = yield* ask({ payTo: treasury })
        yield* Write.send(Payments.set({ nft, to: account.address }))
        const key = yield* ask({})
        yield* ethereum.use((client) => client.setCode({ address: account.address, bytecode: "0x00" }))

        return { nftWallet, given, key, contract: yield* ask({}) }
      }).pipe(Effect.provide(layer))

      assert.deepStrictEqual(codes, {
        nftWallet: "INVALID_ARGUMENT",
        // These get as far as the token, which this copy of Base does not have.
        given: "TOKEN_NOT_PAYABLE",
        key: "TOKEN_NOT_PAYABLE",
        contract: "INVALID_ARGUMENT"
      })
    }))
})

// USDC as it was before it took payments by signature: the function that says whether one was used is not there.
const withoutPayments = Effect.gen(function*() {
  const ethereum = yield* Devnet.chain(Local, "ethereum")
  // Where USDC's proxy keeps the address of its code.
  const slot = keccak256(toHex("org.zeppelinos.proxy.implementation"))
  const word = yield* ethereum.use((client) => client.getStorageAt({ address: usdc, slot }))
  const address: Address = `0x${word?.slice(26)}`
  const code = yield* ethereum.use((client) => client.getCode({ address }))
  const selector = toFunctionSelector("authorizationState(address,bytes32)").slice(2)
  yield* ethereum.use((client) =>
    client.setCode({ address, bytecode: `0x${code?.slice(2).replaceAll(selector, "00000000")}` })
  )
})

DevnetTest.layer(Local, { isolate: true })("X402.delegatePayee", (it) => {
  const service = PromiseX402.toService({ url, payees: [{ chainId: 8453, payTo: treasury }] })

  it.effect.each([
    { title: "the NFT's wallet", isWallet: true },
    { title: "an account", isWallet: false }
  ])(
    "lets $title, as the payment address, be paid at a treasury on another chain",
    ({ isWallet }) =>
      Effect.gen(function*() {
        const { account } = yield* withFacilitator
        const { asked, layer } = yield* withSeller(isWallet ? undefined : account.address, service)
        const { extra } = asked

        const check = yield* Effect.gen(function*() {
          const delegation = yield* X402.delegatePayee({
            nft,
            payTo: treasury,
            token: usdcOnBase,
            chainId: 8453,
            url,
            expires: inDays(90)
          })

          return yield* X402.verifyPayee({
            requirements: {
              ...asked,
              network: "eip155:8453",
              asset: usdcOnBase,
              payTo: treasury,
              extra: { ...extra, erc8004: { ...extra.erc8004, delegation } }
            },
            url
          })
        }).pipe(Effect.provide(layer))

        assert.deepInclude(check, { outcome: "verified-delegation", delegationRule: null, isHolder: true })
      })
  )

  it.effect("signs only as the payment address, and for 90 days at most", () =>
    Effect.gen(function*() {
      const { account, wallet } = yield* withFacilitator
      const { layer } = yield* withSeller(account.address, service)
      const before = signatures(wallet.requests).length
      const delegate = (options: Partial<PromiseX402.delegatePayee.Parameters>) =>
        Effect.map(
          failure(X402.delegatePayee({ nft, payTo: treasury, token: usdc, url, expires: inDays(1), ...options })),
          (reason) => reason._tag === "InvalidArgument" ? reason.argument : reason
        )

      const refused = yield* Effect.all([
        delegate({ account: other }),
        delegate({ expires: inDays(91) }),
        delegate({ expires: inDays(-1) }),
        delegate({ expires: new Date("soon") })
      ]).pipe(Effect.provide(layer))

      assert.deepStrictEqual(refused, ["account", "expires", "expires", "expires"])
      assert.lengthOf(signatures(wallet.requests), before)
    }))
})
