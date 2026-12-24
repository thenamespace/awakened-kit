import { type Awakened as PromiseAwakened, Deployments, Indexer, Plan } from "@awakened-fun/sdk"
import { Awakened, Write } from "@awakened-fun/sdk/effect"
import { Devnet } from "devnet/effect"
import type { DevnetWalletOptions } from "devnet/viem"
import { DevnetTest } from "devnet/vitest/effect"
import { Effect } from "effect"
import {
  type Address,
  createWalletClient,
  custom,
  encodeAbiParameters,
  encodeFunctionData,
  erc20Abi,
  hashMessage,
  hashTypedData,
  type Hex,
  http,
  keccak256,
  type LocalAccount,
  toHex
} from "viem"
import { privateKeyToAccount } from "viem/accounts"

import {
  agentAbi,
  awakenedKitty,
  identityRegistryAbi,
  kitty,
  newestAgentId,
  nft,
  twiceRegisteredName,
  usdc,
  usdcAbi,
  wrappedName
} from "../devnet/agentContracts.ts"
import { Local } from "../devnet/index.ts"

/**
 * An account that exists for the tests to approve.
 *
 * @internal
 */
export const spender: Address = "0x00000000000000000000000000000000000000cc"

/**
 * An address somebody mistyped: its last letter has the wrong case, so the checksum is wrong.
 *
 * @internal
 */
export const mistyped: Address = "0x56609a8e0601B9aFAbC90923bF20DF0523993ca6"

interface Token {
  readonly address: Address
  readonly tokenId: bigint
}

const isSame = (a: Token, b: Token) => a.address === b.address && a.tokenId === b.tokenId

/**
 * An indexer that read Ethereum until the capture, and nothing the tests do after it.
 *
 * @internal
 */
export const indexer = Indexer.make({
  id: "captured",
  getAgents: ({ nft }) =>
    Effect.succeed({
      newestAgentId,
      agentIds: isSame(nft, awakenedKitty) ? [57013n] : isSame(nft, twiceRegisteredName) ? [55641n, 55642n] : []
    })
})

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
      pollingInterval: 50,
      indexer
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
 * The Ethereum node, behind `onRequest`, which sees each request first and can refuse it.
 *
 * @internal
 */
export const nodeBehind = (
  { chain, rpcUrl }: Effect.Success<typeof local>["ethereum"],
  onRequest: (request: { readonly method: string; readonly params?: any }) => void
) => {
  const node = http(rpcUrl)({ chain })

  return {
    1: custom({
      request: async (request) => {
        onRequest(request)

        return node.request(request)
      }
    }, { retryCount: 0 })
  }
}

/**
 * One request to a node.
 *
 * @internal
 */
export interface RpcRequest {
  readonly method: string
  readonly params?: any
}

/**
 * The Ethereum node, which answers the requests `isBehind` names as a server does that has no block after `last`.
 *
 * @internal
 */
export const nodeUntil = (
  { chain, rpcUrl }: Effect.Success<typeof local>["ethereum"],
  last: bigint,
  isBehind: (request: RpcRequest) => boolean
) => {
  const node = http(rpcUrl)({ chain })
  const block = toHex(last)

  return {
    1: custom({
      request: (request: RpcRequest) => {
        if (!isBehind(request)) return node.request(request as never)
        if (request.method === "eth_blockNumber") return Promise.resolve(block)
        const [call, at, ...rest] = request.params ?? []
        if (request.method !== "eth_call") return node.request(request as never)
        if (at !== "latest" && BigInt(at) > last) throw Object.assign(new Error("header not found"), { code: -32000 })

        return node.request({ method: "eth_call", params: [call, block, ...rest] } as never)
      }
    }, { retryCount: 0 })
  }
}

/**
 * A client on Ethereum that signs through a browser wallet of the test's account, with a plan storage of its own.
 * `client` changes the client's options.
 *
 * @internal
 */
export const withWallet = Effect.fnUntraced(function*(
  options?: DevnetWalletOptions,
  client?: Partial<PromiseAwakened.Awakened.Options>
) {
  const setup = yield* local
  const wallet = setup.ethereum.wallet(setup.account, options)
  const layer = Awakened.layer({ ...setup.options, wallet: wallet.client, storage: Plan.memoryStorage(), ...client })

  return { ...setup, wallet, layer }
})

/**
 * `withWallet`, and the clients of two more people: `other` and one of the devnet's accounts.
 *
 * @internal
 */
export const withPeople = Effect.gen(function*() {
  const setup = yield* withWallet()
  const { ethereum, options } = setup
  const layerOf = (account: LocalAccount) =>
    Awakened.layer({
      ...options,
      wallet: createWalletClient({ account, chain: ethereum.chain, transport: http(ethereum.rpcUrl) })
    })
  yield* ethereum.setBalance({ address: other.address, value: 10n ** 18n })

  return { ...setup, otherLayer: layerOf(other), thirdLayer: layerOf(ethereum.accounts[5]!) }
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
 * A client whose account is a Safe with one owner, who signs its messages as Safe{Wallet} asks them to.
 *
 * @internal
 */
export const withSafeWallet = Effect.gen(function*() {
  const setup = yield* local
  const { ethereum } = setup
  const owner = ethereum.accounts[1]!
  const safe = yield* ethereum.safeWallet({ owners: [owner], threshold: 1, autoExecute: true })
  const sign = (hash: Hex) =>
    owner.signTypedData({
      domain: { chainId: ethereum.chainId, verifyingContract: safe.address },
      types: { SafeMessage: [{ name: "message", type: "bytes" }] },
      primaryType: "SafeMessage",
      message: { message: encodeAbiParameters([{ type: "bytes32" }], [hash]) }
    })
  const wallet = createWalletClient({
    account: safe.address,
    chain: ethereum.chain,
    transport: custom({
      request: (request: { readonly method: string; readonly params?: any }) =>
        request.method === "personal_sign"
          ? sign(hashMessage({ raw: request.params[0] }))
          : request.method === "eth_signTypedData_v4"
          ? sign(hashTypedData(JSON.parse(request.params[1])))
          : safe.provider.request(request as never)
    })
  })
  const layer = Awakened.layer({ ...setup.options, wallet, storage: Plan.memoryStorage() })

  return { ...setup, safe, layer }
})

/**
 * The requests that sent something, of all a wallet received.
 *
 * @internal
 */
export const sent = (requests: ReadonlyArray<string>) =>
  requests.filter((method) => method === "eth_sendTransaction" || method === "wallet_sendCalls")

// How each captured collection moves a token.
const transferOf = (token: Token, from: Address, to: Address) =>
  token.address === wrappedName.address
    ? encodeFunctionData({ abi: agentAbi, functionName: "safeTransferFrom", args: [from, to, token.tokenId, 1n, "0x"] })
    : token.address === kitty.address
    ? encodeFunctionData({ abi: agentAbi, functionName: "transfer", args: [to, token.tokenId] })
    : encodeFunctionData({ abi: agentAbi, functionName: "transferFrom", args: [from, to, token.tokenId] })

/**
 * Gives a captured NFT to `account`, from whoever holds it.
 *
 * @internal
 */
export const holdNft = Effect.fnUntraced(function*(account: Address, token: Token = nft) {
  const ethereum = yield* Devnet.chain(Local, "ethereum")
  const holder = yield* ethereum.use((client) =>
    client.readContract({ address: token.address, abi: agentAbi, functionName: "ownerOf", args: [token.tokenId] })
  )
  yield* ethereum.setBalance({ address: holder, value: 10n ** 18n })
  yield* ethereum.use((client) => client.impersonateAccount({ address: holder }))
  yield* ethereum.send({ account: holder, to: token.address, data: transferOf(token, holder, account) })
})

/**
 * Gives an account `amount` of the captured USDC.
 *
 * @internal
 */
export const giveUsdc = Effect.fnUntraced(function*(account: Address, amount: bigint) {
  const ethereum = yield* Devnet.chain(Local, "ethereum")
  // USDC keeps balances in its storage slot 9.
  const slot = keccak256(encodeAbiParameters([{ type: "address" }, { type: "uint256" }], [account, 9n]))
  yield* ethereum.use((client) =>
    client.setStorageAt({ address: usdc, index: slot, value: toHex(amount, { size: 32 }) })
  )
})

/**
 * What an account has of the captured USDC.
 *
 * @internal
 */
export const usdcOf = Effect.fnUntraced(function*(account: Address) {
  const ethereum = yield* Devnet.chain(Local, "ethereum")

  return yield* ethereum.use((client) =>
    client.readContract({ address: usdc, abi: usdcAbi, functionName: "balanceOf", args: [account] })
  )
})

/**
 * Registers an agent that belongs to no NFT, so the next agent's ID moves on by one.
 *
 * @internal
 */
export const registerElsewhere = Effect.gen(function*() {
  const ethereum = yield* Devnet.chain(Local, "ethereum")
  yield* ethereum.setBalance({ address: other.address, value: 10n ** 18n })
  yield* ethereum.use((client) => client.impersonateAccount({ address: other.address }))
  yield* ethereum.send({
    account: other.address,
    to: Deployments.ethereum.contracts.identityRegistry,
    data: encodeFunctionData({ abi: identityRegistryAbi, functionName: "register" })
  })
})

/**
 * A browser wallet of the test's account that `event` happens in front of, once: after the wallet was asked for `method`
 * and before it answers.
 *
 * @internal
 */
export const withWalletDuring = Effect.fnUntraced(function*<E, R>(
  method: string,
  event: Effect.Effect<unknown, E, R>,
  options?: DevnetWalletOptions
) {
  const setup = yield* withWallet(options)
  const run = Effect.runPromiseWith(yield* Effect.context<R>())
  let isFirst = true
  const client = createWalletClient({
    account: setup.account.address,
    chain: setup.ethereum.chain,
    transport: custom({
      request: async (request: { readonly method: string; readonly params?: unknown }) => {
        if (isFirst && request.method === method) {
          isFirst = false
          await run(event)
        }

        return setup.wallet.provider.request(request as never)
      }
    })
  })
  const layer = Awakened.layer({ ...setup.options, wallet: client, storage: Plan.memoryStorage() })

  return { ...setup, layer }
})

/**
 * A local account that only exists in a test.
 *
 * @internal
 */
export const other = privateKeyToAccount("0x0123456789012345678901234567890123456789012345678901234567890123")
