import { parseAbi } from "viem"

// The functions and events the SDK uses of each contract. Their errors are in `errors/contractErrors.ts`.

/** @internal */
export const adapterAbi = parseAbi([
  "struct Binding { uint8 standard; address boundAddress; uint256 tokenId; }",
  "function register(uint8 standard, address boundAddress, uint256 tokenId, string agentURI) returns (uint256 agentId)",
  "function setAgentURI(uint256 agentId, string newURI)",
  "function tokenURI(uint256 agentId) view returns (string)",
  "function bindingOf(uint256 agentId) view returns (Binding)",
  "function getAgentWallet(uint256 agentId) view returns (address)",
  "function setAgentWallet(uint256 agentId, address newWallet, uint256 deadline, bytes signature)",
  "function unsetAgentWallet(uint256 agentId)",
  "function isController(uint256 agentId, address account) view returns (bool)",
  "event AgentBound(uint256 indexed agentId, uint8 indexed standard, address indexed boundAddress, uint256 tokenId, address registeredBy)"
])

/** @internal */
export const identityRegistryAbi = parseAbi(["function register() returns (uint256 agentId)"])

/** @internal */
export const nftAbi = parseAbi([
  "function supportsInterface(bytes4 interfaceId) view returns (bool)",
  "function ownerOf(uint256 tokenId) view returns (address)",
  // One signature in ERC-1155 and ERC-6909.
  "function balanceOf(address account, uint256 id) view returns (uint256)"
])

/** @internal */
export const delegateRegistryAbi = parseAbi([
  "function checkDelegateForERC721(address to, address from, address contract_, uint256 tokenId, bytes32 rights) view returns (bool)"
])

/** @internal */
export const accountRegistryAbi = parseAbi([
  "function createAccount(address implementation, bytes32 salt, uint256 chainId, address tokenContract, uint256 tokenId) returns (address)",
  "function account(address implementation, bytes32 salt, uint256 chainId, address tokenContract, uint256 tokenId) view returns (address)"
])

/** @internal */
export const accountAbi = parseAbi([
  "function token() view returns (uint256 chainId, address tokenContract, uint256 tokenId)"
])
