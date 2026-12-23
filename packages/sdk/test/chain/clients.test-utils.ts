import { type Awakened as PromiseAwakened, Plan } from "@awakened/sdk"
import { Awakened, Write } from "@awakened/sdk/effect"
import { Devnet } from "devnet/effect"
import type { DevnetWalletOptions } from "devnet/viem"
import { DevnetTest } from "devnet/vitest/effect"
import { Effect } from "effect"
import { type Address, createWalletClient, custom, encodeFunctionData, erc20Abi, http } from "viem"
import { privateKeyToAccount } from "viem/accounts"

import { agentAbi, nft } from "../devnet/agentContracts.ts"
import { Local } from "../devnet/index.ts"

/**
 * An account that exists for the tests to approve.
 *
 * @internal
 */
export const spender: Address = "0x00000000000000000000000000000000000000cc"

/**
 * The two chains, how a client reaches them, and the writes the tests send: `approve` sets an allowance they can read
 * back, and `overspend` reverts, since no test account holds the token.
 *
 * @internal
 */
export const local = Effect.gen(function*() {
  const ethereum = yield* Devnet.chain(Local, "ethereum")
  const base = yield* Devnet.chain(Local, "base")
  const account = yield* DevnetTest.TestAccount
  // The token has one address on both chains.
  const token = ethereum.tokens.USDC.address
  const chainOf = (chainId: number) => (chainId === base.chainId ? base : ethereum)

  return {
    ethereum,
    base,
    account,
    token,
    options: {
      chain: ethereum.chain,
      transports: { [ethereum.chainId]: http(ethereum.rpcUrl), [base.chainId]: http(base.rpcUrl) },
      publicRpc: false,
      pollingInterval: 50
    } satisfies PromiseAwakened.Awakened.Options,
    approve: (amount: bigint, chainId: number = ethereum.chainId) =>
      Write.fromCalls({
        operation: "Test.approve",
        chainId,
        calls: [{
          to: token,
          data: encodeFunctionData({ abi: erc20Abi, functionName: "approve", args: [spender, amount] })
        }]
      }),
    overspend: Write.fromCalls({
      operation: "Test.overspend",
      calls: [{
        to: token,
        data: encodeFunctionData({ abi: erc20Abi, functionName: "transfer", args: [spender, 1n] })
      }]
    }),
    allowance: (owner: Address = account.address, chainId: number = ethereum.chainId) =>
      chainOf(chainId).use((client) =>
        client.readContract({ address: token, abi: erc20Abi, functionName: "allowance", args: [owner, spender] })
      ),
    nonce: (chainId: number = ethereum.chainId) =>
      chainOf(chainId).use((client) => client.getTransactionCount({ address: account.address }))
  }
})

/**
 * A client on Ethereum that signs through a browser wallet of the test's account, with a plan storage of its own.
 *
 * @internal
 */
export const withWallet = Effect.fnUntraced(function*(options?: DevnetWalletOptions) {
  const setup = yield* local
  const wallet = setup.ethereum.wallet(setup.account, options)
  const layer = Awakened.layer({ ...setup.options, wallet: wallet.client, storage: Plan.memoryStorage() })

  return { ...setup, wallet, layer }
})

/**
 * The test account's browser wallet as MetaMask is before its account upgrade: it says it is ready to batch, and asks
 * its holder to upgrade the account at the first batch. A holder who refuses gives EIP-5792's error 5750.
 *
 * @internal
 */
export const withReadyWallet = Effect.fnUntraced(function*(upgrade: "accept" | "refuse") {
  const setup = yield* withWallet({ atomic: true })
  const { ethereum, wallet } = setup
  const client = createWalletClient({
    account: setup.account.address,
    chain: ethereum.chain,
    transport: custom({
      request: async (request: { readonly method: string; readonly params?: unknown }) => {
        if (upgrade === "refuse" && request.method === "wallet_sendCalls") {
          throw Object.assign(new Error("the holder refused the upgrade"), { code: 5750 })
        }
        const answer = await wallet.provider.request(request as never)

        return request.method === "wallet_getCapabilities" ? { "0x1": { atomic: { status: "ready" } } } : answer
      }
    })
  })
  const layer = Awakened.layer({ ...setup.options, wallet: client, storage: Plan.memoryStorage() })

  return { ...setup, layer }
})

/**
 * The requests that sent something, of all a wallet received.
 *
 * @internal
 */
export const sent = (requests: ReadonlyArray<string>) =>
  requests.filter((method) => method === "eth_sendTransaction" || method === "wallet_sendCalls")

/**
 * Gives the captured NFT to `account`, from whoever held it on Ethereum.
 *
 * @internal
 */
export const holdNft = Effect.fnUntraced(function*(account: Address) {
  const ethereum = yield* Devnet.chain(Local, "ethereum")
  const holder = yield* ethereum.use((client) =>
    client.readContract({ address: nft.address, abi: agentAbi, functionName: "ownerOf", args: [nft.tokenId] })
  )
  yield* ethereum.setBalance({ address: holder, value: 10n ** 18n })
  yield* ethereum.use((client) => client.impersonateAccount({ address: holder }))
  yield* ethereum.send({
    account: holder,
    to: nft.address,
    data: encodeFunctionData({ abi: agentAbi, functionName: "transferFrom", args: [holder, account, nft.tokenId] })
  })
})

/**
 * A local account that only exists in a test.
 *
 * @internal
 */
export const other = privateKeyToAccount("0x0123456789012345678901234567890123456789012345678901234567890123")
