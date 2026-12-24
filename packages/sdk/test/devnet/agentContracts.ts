import { parseAbi } from "viem"

// The NFTs the captured chain copies from Ethereum. Tests take one from its holder (`holdNft`) before they use it.

/**
 * An NFT without an agent.
 *
 * @internal
 */
export const nft = { address: "0xBC4CA0EdA7647A8aB7C2061c2E118A18a936f13D", tokenId: 2222n } as const

/**
 * More NFTs of the same collection, without agents.
 *
 * @internal
 */
export const moreTokenIds = [2223n, 2224n, 2225n, 2226n] as const

const cryptoKitties = "0x06012c8cf97BEaD5deAe237070F9587f8E7A266d"

/**
 * A CryptoKitty without an agent: an ERC-721 contract older than ERC-165.
 *
 * @internal
 */
export const kitty = { address: cryptoKitties, tokenId: 1n } as const

/**
 * A CryptoKitty with agent 57013, registered on Ethereum before the capture.
 *
 * @internal
 */
export const awakenedKitty = { address: cryptoKitties, tokenId: 92044n } as const

const nameWrapper = "0xD4416b13d2b3a9aBae7AcD5D6C2BbDBE25686401"

/**
 * A wrapped ENS name without an agent: an ERC-1155 token whose contract also answers `ownerOf`.
 *
 * @internal
 */
export const wrappedName = {
  address: nameWrapper,
  tokenId: 72605278265555224024826841680944901497113126208881941380492458374867009984502n
} as const

/**
 * A wrapped ENS name with two agents, 55641 and 55642.
 *
 * @internal
 */
export const twiceRegisteredName = {
  address: nameWrapper,
  tokenId: 51051109789777207369038936727223743176517668452889440612679004192631995233862n
} as const

/**
 * A CryptoPunk, which is not an ERC-721 token.
 *
 * @internal
 */
export const punk = { address: "0xb47e3cd837dDF8e4c57F05d70Ab865de6e193BBB", tokenId: 1n } as const

/**
 * An ENS name in ENSv1's registry, whose resolver takes records from its owner.
 *
 * @internal
 */
export const ensName = {
  name: "fox.eth",
  owner: "0x56609a8e0601B9aFAbC90923bF20DF0523993cA6",
  resolver: "0x4976fb03C32e5B8cfe2b6cCB31c09Ba78EBaBa41"
} as const

/**
 * An ENS name in ENSv2, with a resolver of its own.
 *
 * @internal
 */
export const ensV2Name = {
  name: "nick.eth",
  owner: "0xb8c2C29ee19D8307cb7255e1Cd9CbDE883A267d5",
  resolver: "0xF4f1007EA430848F2fAd60e405A54Fc100fEc341"
} as const

/**
 * The newest agent on Ethereum when the chain was captured.
 *
 * @internal
 */
export const newestAgentId = 58258n

/**
 * The calls the tests make on the agent contracts and on the NFTs they are made for.
 *
 * @internal
 */
export const agentAbi = parseAbi([
  "struct Binding { uint8 standard; address boundAddress; uint256 tokenId; }",
  "struct MetadataEntry { string metadataKey; bytes metadataValue; }",
  "function register(uint8 standard, address token, uint256 tokenId, string agentURI) returns (uint256 agentId)",
  "function counterfactualRegister(uint8 standard, address token, uint256 tokenId, string agentURI) returns (bytes32)",
  "function setAgentURI(uint256 agentId, string newURI)",
  "function setMetadata(uint256 agentId, string metadataKey, bytes metadataValue)",
  "function setMetadataBatch(uint256 agentId, MetadataEntry[] metadata)",
  "function setAgentWallet(uint256 agentId, address newWallet, uint256 deadline, bytes signature)",
  "function unsetAgentWallet(uint256 agentId)",
  "function isController(uint256 agentId, address account) view returns (bool)",
  "function bindingOf(uint256 agentId) view returns (Binding)",
  "function bindingHashOf(uint256 agentId) view returns (bytes32)",
  "function getMetadata(uint256 agentId, string metadataKey) view returns (bytes)",
  "function getAgentWallet(uint256 agentId) view returns (address)",
  "function createAccount(address implementation, bytes32 salt, uint256 chainId, address token, uint256 tokenId) returns (address)",
  "function account(address implementation, bytes32 salt, uint256 chainId, address token, uint256 tokenId) view returns (address)",
  "function owner() view returns (address)",
  "function ownerOf(uint256 tokenId) view returns (address)",
  "function balanceOf(address account, uint256 id) view returns (uint256)",
  "function supportsInterface(bytes4 interfaceId) view returns (bool)",
  "function tokenURI(uint256 tokenId) view returns (string)",
  "function transferFrom(address from, address to, uint256 tokenId)",
  // CryptoKitties has no `transferFrom` a holder can call.
  "function transfer(address to, uint256 tokenId)",
  "function safeTransferFrom(address from, address to, uint256 id, uint256 amount, bytes data)",
  "function delegateERC721(address to, address contract_, uint256 tokenId, bytes32 rights, bool enable) returns (bytes32)",
  "function checkDelegateForERC721(address to, address from, address contract_, uint256 tokenId, bytes32 rights) view returns (bool)",
  "event Transfer(address indexed from, address indexed to, uint256 indexed tokenId)"
])

/**
 * ENS's contracts: the Universal Resolver, ENSv1's registry, and the resolvers of both versions.
 *
 * @internal
 */
export const ensAbi = parseAbi([
  "function findResolver(bytes name) view returns (address resolver, bytes32 node, uint256 offset)",
  "function resolveWithGateways(bytes name, bytes data, string[] gateways) view returns (bytes result, address resolver)",
  "function resolver(bytes32 node) view returns (address)",
  "function text(bytes32 node, string key) view returns (string)",
  "function addr(bytes32 node, uint256 coinType) view returns (bytes)",
  "function supportsInterface(bytes4 interfaceId) view returns (bool)",
  "function multicall(bytes[] data) returns (bytes[] results)",
  "function setText(bytes32 node, string key, string value)",
  "function setAddr(bytes32 node, uint256 coinType, bytes value)"
])

/**
 * What an ENSv2 resolver takes: the name written out, not its hash.
 *
 * @internal
 */
export const ensV2Abi = parseAbi([
  "function setText(bytes name, string key, string value)",
  "function setAddress(bytes name, uint256 coinType, bytes value)"
])

/**
 * The ERC-8004 registry's own `register`, which makes an agent that belongs to no NFT.
 *
 * @internal
 */
export const identityRegistryAbi = parseAbi(["function register() returns (uint256 agentId)"])

/**
 * Circle's USDC on Ethereum. Unlike the devnet's own token, it takes payments by signature from smart accounts (ERC-3009
 * with ERC-1271).
 *
 * @internal
 */
export const usdc = "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48"

/**
 * What the tests do with USDC.
 *
 * @internal
 */
export const usdcAbi = parseAbi([
  "function balanceOf(address account) view returns (uint256)",
  "function transferWithAuthorization(address from, address to, uint256 value, uint256 validAfter, uint256 validBefore, bytes32 nonce, bytes signature)"
])

/**
 * What a test or the capture does in ERC-8004's reputation registry without the SDK.
 *
 * @internal
 */
export const reputationAbi = parseAbi([
  "function giveFeedback(uint256 agentId, int128 value, uint8 valueDecimals, string tag1, string tag2, string endpoint, string feedbackURI, bytes32 feedbackHash)",
  "function getClients(uint256 agentId) view returns (address[])",
  "function getResponseCount(uint256 agentId, address clientAddress, uint64 feedbackIndex, address[] responders) view returns (uint64 count)"
])

/**
 * ERC-8004's validation registry on Ethereum. It reads the identity registry of the testnets, so the tests change that.
 *
 * @internal
 */
export const validationRegistry = "0x8004Cb1BF31DAf7788923b405b754f57acEB4272"

/**
 * What the tests ask of the validation registry without the SDK.
 *
 * @internal
 */
export const validationAbi = parseAbi([
  "function getIdentityRegistry() view returns (address)",
  "function validationRequest(address validatorAddress, uint256 agentId, string requestURI, bytes32 requestHash)"
])

/**
 * What a test or the capture does in the ERC-8257 tool registry, and in OpenSea's rule for holders, without the SDK.
 *
 * @internal
 */
export const toolAbi = parseAbi([
  "struct ToolConfig { address creator; string metadataURI; bytes32 manifestHash; address accessPredicate; }",
  "function registerTool(string metadataURI, bytes32 manifestHash, address accessPredicate) returns (uint256 toolId)",
  "function getToolConfig(uint256 toolId) view returns (ToolConfig)",
  "function setCollections(uint256 toolId, address[] collections)"
])

/**
 * The last tool somebody published on Ethereum before the capture.
 *
 * @internal
 */
export const newestToolId = 263n

/**
 * How OpenSea moves NFTs: the conduit an NFT's holder approves, and the key orders name it by.
 *
 * @internal
 */
export const openSeaConduit = {
  address: "0x1E0049783F008A0085193E00003D00cd54003c71",
  key: "0x0000007b02230091a7ed01230072f7006a004d60a8d4e71d599b8104250f0000",
  controller: "0x00000000F9490004C11Cef243f5400493c00Ad63"
} as const

/**
 * What the capture asks of Seaport, its conduits and their controller.
 *
 * @internal
 */
export const seaportAbi = parseAbi([
  "struct ConduitTransfer { uint8 itemType; address token; address from; address to; uint256 identifier; uint256 amount; }",
  "function information() view returns (string version, bytes32 domainSeparator, address conduitController)",
  "function getCounter(address offerer) view returns (uint256 counter)",
  "function getOrderStatus(bytes32 orderHash) view returns (bool isValidated, bool isCancelled, uint256 totalFilled, uint256 totalSize)",
  "function getConduit(bytes32 conduitKey) view returns (address conduit, bool exists)",
  "function execute(ConduitTransfer[] transfers) returns (bytes4 magicValue)"
])
