/**
 * The contracts agents use on each chain: ERC-8004 identities and reviews, the ERC-8217 adapter that binds them to an
 * NFT, and the ERC-6551 wallets NFTs own. The SDK ships them for Ethereum, Base, Robinhood Chain and the testnet Sepolia.
 *
 * **Example** (Reading an address)
 *
 * ```ts import.meta.vitest
 * import { Deployments } from "@awakened-fun/sdk"
 *
 * Deployments.base.contracts.adapter // => "0x270d25D2c59A8bcA1B0f40ad95fF7806c0025c27"
 * Deployments.get({ chainId: 4663 })?.name // => "robinhood"
 * ```
 *
 * @stability stable
 * @since 0.1.0
 */
import * as Arr from "effect/Array"
import { type Address, isAddress } from "viem"

/**
 * The contracts agents use on one chain.
 *
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export interface Deployment {
  /** Names it in error messages and logs, such as `"ethereum"`. */
  readonly name: string
  readonly chainId: number
  readonly contracts: Contracts
  /**
   * The block the adapter was deployed in, where a client without an indexer starts to read its events.
   *
   * @default 0
   */
  readonly startBlock?: bigint | undefined
  /**
   * Whether its agents are only for testing. `Agent.find` keeps them apart from real ones.
   *
   * @default false
   */
  readonly isTestnet?: boolean | undefined
}

/**
 * The addresses of a `Deployment`: what every agent needs, and what one feature each needs. A deployment without an
 * optional contract, such as a devnet's, serves everything but that feature.
 *
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export interface Contracts {
  /** The ERC-8004 identity registry, an ERC-721 contract whose tokens are agents. */
  readonly identityRegistry: Address
  /** The ERC-8217 adapter, which registers an agent and binds it to an NFT. */
  readonly adapter: Address
  /** The ERC-6551 registry, which creates the wallets NFTs own. */
  readonly accountRegistry: Address
  /** The implementation those wallets run: Tokenbound's AccountV3. */
  readonly accountImplementation: Address
  /** The ERC-8004 reputation registry, for reviews. */
  readonly reputationRegistry?: Address | undefined
  /** delegate.xyz's registry, version 2, for delegates that act for the holder. */
  readonly delegateRegistry?: Address | undefined
  /** Seaport 1.6, for selling and buying the NFT. */
  readonly seaport?: Address | undefined
  /** The ERC-8257 registry of tools for agents. */
  readonly toolRegistry?: Address | undefined
  /** OpenSea's ERC-721 rule for that registry: it lets the holders of some collections use a tool. */
  readonly toolHolderPredicate?: Address | undefined
  /** The ERC-4337 EntryPoint the NFT's wallet accepts, version 0.6. */
  readonly entryPoint?: Address | undefined
  /** ENS's Universal Resolver, on Ethereum and Sepolia only. */
  readonly universalResolver?: Address | undefined
  /** ENSv1's registry, which knows where the records of a name that has not moved to ENSv2 are written. */
  readonly ensRegistry?: Address | undefined
  /** The resolver ENSv2 answers with for such a name. It only reads. */
  readonly ensV1Resolver?: Address | undefined
}

// Deployed at one address on every chain.
const shared = {
  identityRegistry: "0x8004A169FB4a3325136EB29fA0ceB6D2e539a432",
  reputationRegistry: "0x8004BAa17C55a88189AE136b182e5fdA19dE9b63",
  accountRegistry: "0x000000006551c19487814612e58FE06813775758",
  delegateRegistry: "0x00000000000000447e69651d841bD8D104Bed493",
  seaport: "0x0000000000000068F116a894984e2DB1123eB395",
  toolRegistry: "0x265BB2DBFC0A8165C9A1941Eb1372F349baD2cf1",
  toolHolderPredicate: "0xc8721c9A776958FfFfEb602DA1b708bf1D318379",
  entryPoint: "0x5FF137D4b0FDCD49DcA30c7CF57E578a026d2789"
} as const satisfies Partial<Contracts>

/**
 * The contracts on Ethereum.
 *
 * @stability stable
 * @category constants
 * @since 0.1.0
 */
export const ethereum = {
  name: "ethereum",
  chainId: 1,
  startBlock: BigInt(24_821_152),
  contracts: {
    ...shared,
    adapter: "0xde152AfB7db5373F34876E1499fbD893A82dD336",
    accountImplementation: "0x42618C83822951b16CFe5029206F68F4F22fA64d",
    universalResolver: "0xeEeEEEeE14D718C2B47D9923Deab1335E144EeEe",
    ensRegistry: "0x00000000000C2E074eC69A0dFb2997BA6C7d2e1e",
    ensV1Resolver: "0x394D8EB4a4fDF599384DeAb25F31d111d755c398"
  }
} as const satisfies Deployment

/**
 * The contracts on Base.
 *
 * @stability stable
 * @category constants
 * @since 0.1.0
 */
export const base = {
  name: "base",
  chainId: 8453,
  startBlock: BigInt(44_347_671),
  contracts: {
    ...shared,
    adapter: "0x270d25D2c59A8bcA1B0f40ad95fF7806c0025c27",
    accountImplementation: "0x7353ce59568e65057cEC3Df7C4370b522E725535"
  }
} as const satisfies Deployment

/**
 * The contracts on Robinhood Chain.
 *
 * @stability stable
 * @category constants
 * @since 0.1.0
 */
export const robinhood = {
  name: "robinhood",
  chainId: 4663,
  startBlock: BigInt(75_785_682),
  contracts: {
    ...shared,
    adapter: "0x000000009d62675362a58911e3f32FEcf46F5E18",
    accountImplementation: "0xBF2C1C318977Fd65a73A91414187cDE856466bD9"
  }
} as const satisfies Deployment

/**
 * The contracts on the testnet Sepolia.
 *
 * **Details**
 *
 * - Names are those of ENS on Sepolia, not Ethereum's.
 * - `Tools` has no registry there, and `OpenSea` serves no testnet.
 *
 * @stability unstable
 * @category constants
 * @since 0.1.0
 */
export const sepolia = {
  name: "sepolia",
  chainId: 11_155_111,
  startBlock: BigInt(10_597_910),
  isTestnet: true,
  contracts: {
    // ERC-8004 has other registries on testnets.
    identityRegistry: "0x8004A818BFB912233c491871b3d84c89A494BD9e",
    reputationRegistry: "0x8004B663056A597Dffe9eCcC1965A193B7388713",
    adapter: "0x7621630cB63a73a194f45A3E6801B8C6A7eC2f92",
    accountRegistry: shared.accountRegistry,
    accountImplementation: "0x41C8f39463A868d3A88af00cd0fe7102F30E44eC",
    delegateRegistry: shared.delegateRegistry,
    seaport: shared.seaport,
    entryPoint: shared.entryPoint,
    universalResolver: ethereum.contracts.universalResolver,
    ensRegistry: ethereum.contracts.ensRegistry,
    ensV1Resolver: "0x551480F1492C616526BaDad2C84AE3E13524C9f6"
  }
} as const satisfies Deployment

const builtIn: ReadonlyArray<Deployment> = [ethereum, base, robinhood, sepolia]

/**
 * The built-in deployment of a chain, or `undefined` when the SDK ships none.
 *
 * **Example** (Looking up a chain)
 *
 * ```ts import.meta.vitest
 * import { Deployments } from "@awakened-fun/sdk"
 *
 * Deployments.get({ chainId: 1 })?.contracts.adapter // => "0xde152AfB7db5373F34876E1499fbD893A82dD336"
 * Deployments.get({ chainId: 31337 }) // => undefined
 * ```
 *
 * @stability stable
 * @category getters
 * @since 0.1.0
 */
export const get = (options: { readonly chainId: number }): Deployment | undefined =>
  builtIn.find((deployment) => deployment.chainId === options.chainId)

/**
 * The built-in deployments.
 *
 * **Example** (Listing supported chains)
 *
 * ```ts import.meta.vitest
 * import { Deployments } from "@awakened-fun/sdk"
 *
 * Deployments.list().map((deployment) => deployment.chainId) // => [1, 8453, 4663, 11155111]
 * ```
 *
 * @stability stable
 * @category getters
 * @since 0.1.0
 */
export const list = (): ReadonlyArray<Deployment> => builtIn

const required = [
  "identityRegistry",
  "adapter",
  "accountRegistry",
  "accountImplementation"
] as const satisfies ReadonlyArray<
  keyof Contracts
>

/**
 * Every problem in a deployment, or an empty array when it is valid.
 *
 * **Details**
 *
 * Checks that the chain ID is a positive integer, that every required contract is there, and that every address is
 * well-formed. It does not read the chain.
 *
 * **Example** (Checking a devnet's deployment)
 *
 * ```ts import.meta.vitest
 * import { Deployments } from "@awakened-fun/sdk"
 *
 * const { ethereum } = Deployments
 *
 * Deployments.issues({ ...ethereum, name: "fork" }) // => []
 *
 * const broken = { ...ethereum, contracts: { ...ethereum.contracts, adapter: "0x1234" as const } }
 * Deployments.issues(broken) // => ["contracts.adapter is not an address"]
 * ```
 *
 * @stability stable
 * @category validation
 * @since 0.1.0
 */
export const issues = (deployment: Deployment): ReadonlyArray<string> => {
  const { chainId, contracts } = deployment

  return [
    ...(Number.isSafeInteger(chainId) && chainId > 0 ? [] : ["chainId is not a positive integer"]),
    ...Arr.map(
      Arr.filter(required, (name) => contracts[name] === undefined),
      (name) => `contracts.${name} is missing`
    ),
    ...Arr.flatMap(
      Object.entries(contracts),
      ([name, address]) => address === undefined || isAddress(address) ? [] : [`contracts.${name} is not an address`]
    )
  ]
}
