import { parseAbi } from "viem"

// The functions and events the SDK uses of each contract. Their errors are in `errors/contractErrors.ts`.

/** @internal */
export const adapterAbi = parseAbi([
  "struct Binding { uint8 standard; address boundAddress; uint256 tokenId; }",
  "struct MetadataEntry { string metadataKey; bytes metadataValue; }",
  "function register(uint8 standard, address boundAddress, uint256 tokenId, string agentURI) returns (uint256 agentId)",
  "function counterfactualRegister(uint8 standard, address boundAddress, uint256 tokenId, string agentURI) returns (bytes32 ubid)",
  "function setAgentURI(uint256 agentId, string newURI)",
  "function tokenURI(uint256 agentId) view returns (string)",
  "function bindingOf(uint256 agentId) view returns (Binding)",
  "function getAgentWallet(uint256 agentId) view returns (address)",
  "function setAgentWallet(uint256 agentId, address newWallet, uint256 deadline, bytes signature)",
  "function unsetAgentWallet(uint256 agentId)",
  "function getMetadata(uint256 agentId, string metadataKey) view returns (bytes)",
  "function setMetadataBatch(uint256 agentId, MetadataEntry[] metadata)",
  "function isController(uint256 agentId, address account) view returns (bool)",
  "function attest(uint8 attestationType, bytes32 ubid, bytes32 variant, bytes data)",
  "function revoke(bytes32 attestationId)",
  "event AgentBound(uint256 indexed agentId, uint8 indexed standard, address indexed boundAddress, uint256 tokenId, address registeredBy)",
  "event AgentURISet(uint256 indexed agentId, string newURI, address indexed updatedBy)",
  "event AgentWalletSet(uint256 indexed agentId, address indexed newWallet, address indexed updatedBy)",
  "event AgentWalletUnset(uint256 indexed agentId, address indexed updatedBy)",
  "event MetadataSet(uint256 indexed agentId, string metadataKey, bytes metadataValue, address indexed updatedBy)"
])

// Not with the adapter's other events: these are about a UBID, and `Event` reads those of an agent.
/** @internal */
export const attestationAbi = parseAbi([
  "event Attested(address indexed attester, uint8 indexed attestationType, bytes32 indexed ubid, bytes32 attestationId, bytes32 variant, bytes data)",
  "event AttestationRevoked(bytes32 indexed attestationId, address indexed revoker)"
])

/** @internal */
export const reputationAbi = parseAbi([
  "function giveFeedback(uint256 agentId, int128 value, uint8 valueDecimals, string tag1, string tag2, string endpoint, string feedbackURI, bytes32 feedbackHash)",
  "function revokeFeedback(uint256 agentId, uint64 feedbackIndex)",
  "function appendResponse(uint256 agentId, address clientAddress, uint64 feedbackIndex, string responseURI, bytes32 responseHash)",
  "function getClients(uint256 agentId) view returns (address[])",
  "function getLastIndex(uint256 agentId, address clientAddress) view returns (uint64)",
  "function readAllFeedback(uint256 agentId, address[] clientAddresses, string tag1, string tag2, bool includeRevoked) view returns (address[] clients, uint64[] feedbackIndexes, int128[] values, uint8[] valueDecimals, string[] tag1s, string[] tag2s, bool[] revokedStatuses)",
  "event NewFeedback(uint256 indexed agentId, address indexed clientAddress, uint64 feedbackIndex, int128 value, uint8 valueDecimals, string indexed indexedTag1, string tag1, string tag2, string endpoint, string feedbackURI, bytes32 feedbackHash)"
])

/** @internal */
export const validationAbi = parseAbi([
  "function getIdentityRegistry() view returns (address)",
  "function getAgentValidations(uint256 agentId) view returns (bytes32[])",
  "function getValidationStatus(bytes32 requestHash) view returns (address validatorAddress, uint256 agentId, uint8 response, bytes32 responseHash, string tag, uint256 lastUpdate)",
  "function getSummary(uint256 agentId, address[] validatorAddresses, string tag) view returns (uint64 count, uint8 averageResponse)",
  "function validationResponse(bytes32 requestHash, uint8 response, string responseURI, bytes32 responseHash, string tag)"
])

// ERC-8126.
/** @internal */
export const riskAbi = parseAbi(["function getLatestRiskScore(uint256 agentId) view returns (uint8)"])

// ERC-8257.
/** @internal */
export const toolRegistryAbi = parseAbi([
  "struct ToolConfig { address creator; string metadataURI; bytes32 manifestHash; address accessPredicate; }",
  "function registerTool(string metadataURI, bytes32 manifestHash, address accessPredicate) returns (uint256 toolId)",
  "function updateToolMetadata(uint256 toolId, string newURI, bytes32 newHash)",
  "function setAccessPredicate(uint256 toolId, address newPredicate)",
  "function deregisterTool(uint256 toolId)",
  "function getToolConfig(uint256 toolId) view returns (ToolConfig)",
  "function tryHasAccess(uint256 toolId, address account, bytes data) view returns (bool ok, bool granted)",
  "function toolCount() view returns (uint256)",
  "event ToolRegistered(uint256 indexed toolId, address indexed creator, address indexed accessPredicate, string metadataURI, bytes32 manifestHash)"
])

// What every rule of that registry has, and OpenSea's rule for the holders of collections.
/** @internal */
export const toolPredicateAbi = parseAbi([
  "function name() view returns (string)",
  "function setCollections(uint256 toolId, address[] collections)",
  "function getCollections(uint256 toolId) view returns (address[])"
])

/** @internal */
export const identityRegistryAbi = parseAbi([
  "function register() returns (uint256 agentId)",
  "function ownerOf(uint256 agentId) view returns (address)",
  "function tokenURI(uint256 agentId) view returns (string)",
  "function getAgentWallet(uint256 agentId) view returns (address)"
])

// Not with the registry's functions: the adapter has an event of the same name.
/** @internal */
export const agentMetadataAbi = parseAbi([
  "event MetadataSet(uint256 indexed agentId, string indexed indexedMetadataKey, string metadataKey, bytes metadataValue)"
])

/** @internal */
export const nftAbi = parseAbi([
  "function supportsInterface(bytes4 interfaceId) view returns (bool)",
  "function ownerOf(uint256 tokenId) view returns (address)",
  // One signature in ERC-1155 and ERC-6909.
  "function balanceOf(address account, uint256 id) view returns (uint256)"
])

/** @internal */
export const transferAbi = parseAbi([
  "event Transfer(address indexed from, address indexed to, uint256 indexed tokenId)"
])

// CryptoKitties is older than ERC-721 and indexes nothing. The event has the same topic.
/** @internal */
export const oldTransferAbi = parseAbi(["event Transfer(address from, address to, uint256 tokenId)"])

/** @internal */
export const delegateRegistryAbi = parseAbi([
  "function delegateERC721(address to, address contract_, uint256 tokenId, bytes32 rights, bool enable) payable returns (bytes32 hash)",
  "function checkDelegateForERC721(address to, address from, address contract_, uint256 tokenId, bytes32 rights) view returns (bool)"
])

/** @internal */
export const accountRegistryAbi = parseAbi([
  "function createAccount(address implementation, bytes32 salt, uint256 chainId, address tokenContract, uint256 tokenId) returns (address)",
  "function account(address implementation, bytes32 salt, uint256 chainId, address tokenContract, uint256 tokenId) view returns (address)"
])

/** @internal */
export const accountAbi = parseAbi([
  "struct Operation { address to; uint256 value; bytes data; uint8 operation; }",
  "function token() view returns (uint256 chainId, address tokenContract, uint256 tokenId)",
  "function isValidSigner(address signer, bytes context) view returns (bytes4 magicValue)",
  "function execute(address to, uint256 value, bytes data, uint8 operation) payable returns (bytes)",
  "function executeBatch(Operation[] operations) payable returns (bytes[])",
  "function lock(uint256 lockedUntil)",
  "function lockedUntil() view returns (uint256)",
  "function setPermissions(address[] callers, bool[] permissions)",
  "function permissions(address owner, address caller) view returns (bool)",
  "event PermissionUpdated(address owner, address caller, bool hasPermission)"
])

// The ERC-4337 EntryPoint, version 0.6.
/** @internal */
export const entryPointAbi = parseAbi([
  "function getNonce(address sender, uint192 key) view returns (uint256 nonce)",
  "event UserOperationEvent(bytes32 indexed userOpHash, address indexed sender, address indexed paymaster, uint256 nonce, bool success, uint256 actualGasCost, uint256 actualGasUsed)"
])

// What spends an ERC-7710 permission.
/** @internal */
export const delegationManagerAbi = parseAbi([
  "function redeemDelegations(bytes[] permissionContexts, bytes32[] modes, bytes[] executionCallDatas)"
])

// How tokens of every standard move. ERC-20 shares the first two with ERC-721.
/** @internal */
export const tokenTransferAbi = parseAbi([
  "function transfer(address to, uint256 value)",
  "function transferFrom(address from, address to, uint256 tokenId)",
  "function safeTransferFrom(address from, address to, uint256 tokenId)",
  "function safeTransferFrom(address from, address to, uint256 tokenId, bytes data)",
  "function safeTransferFrom(address from, address to, uint256 id, uint256 amount, bytes data)",
  "function transfer(address to, uint256 id, uint256 amount)"
])

// Who may move an account's tokens. ERC-20 and ERC-721 share the `Approval` event, and ERC-721 indexes the ID.
/** @internal */
export const approvalAbi = parseAbi([
  "event Approval(address indexed owner, address indexed spender, uint256 value)",
  "event ApprovalForAll(address indexed owner, address indexed operator, bool approved)",
  "function allowance(address owner, address spender) view returns (uint256)",
  "function getApproved(uint256 tokenId) view returns (address)",
  "function isApprovedForAll(address owner, address operator) view returns (bool)",
  // An amount for ERC-20, and an ID for ERC-721.
  "function approve(address spender, uint256 value)",
  "function setApprovalForAll(address operator, bool approved)"
])

/** @internal */
export const ensAbi = parseAbi([
  "function findResolver(bytes name) view returns (address resolver, bytes32 node, uint256 offset)",
  "function resolver(bytes32 node) view returns (address)",
  "function supportsInterface(bytes4 interfaceId) view returns (bool)",
  "function multicall(bytes[] data) returns (bytes[] results)",
  "function setText(bytes32 node, string key, string value)",
  "function setAddr(bytes32 node, uint256 coinType, bytes value)"
])

// ENSv2's resolvers take the name written out, not its hash.
/** @internal */
export const ensV2Abi = parseAbi([
  "function setText(bytes name, string key, string value)",
  "function setAddress(bytes name, uint256 coinType, bytes value)"
])

/**
 * What a token with payments by signature has (ERC-3009).
 *
 * @internal
 */
export const authorizationAbi = parseAbi([
  "function name() view returns (string)",
  "function version() view returns (string)",
  "function DOMAIN_SEPARATOR() view returns (bytes32)",
  "function authorizationState(address authorizer, bytes32 nonce) view returns (bool)"
])

/** @internal */
export const skillAbi = parseAbi([
  "struct SkillBinding { bytes32 mdHash; bytes32 packageHash; uint64 version; }",
  "function supportsInterface(bytes4 interfaceId) view returns (bool)",
  "function ownerOf(uint256 tokenId) view returns (address)",
  "function skillOf(uint256 tokenId) view returns (SkillBinding)",
  "function skillURI(uint256 tokenId) view returns (string)",
  "function updateAuthorityOf(uint256 tokenId) view returns (address)",
  "function isSkillFrozen(uint256 tokenId) view returns (bool)",
  "function skillDocument(uint256 tokenId) view returns (bytes)"
])
