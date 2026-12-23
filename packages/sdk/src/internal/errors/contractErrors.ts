import { type Abi, parseAbi } from "viem"

/**
 * The custom errors of the contracts the SDK calls, for decoding a revert no matter which of them raised it. A plain
 * `Abi`: decoding reads only the error's name and arguments, so the type checker is spared a union over every error.
 *
 * @internal
 */
export const contractErrors: Abi = parseAbi([
  // OpenZeppelin 5, which the ERC-8004 registries, the ERC-8217 adapter and many NFT and token contracts build on.
  "error AddressEmptyCode(address target)",
  "error ERC1155InsufficientBalance(address sender, uint256 balance, uint256 needed, uint256 tokenId)",
  "error ERC1155InvalidReceiver(address receiver)",
  "error ERC1155MissingApprovalForAll(address operator, address owner)",
  "error ERC20InsufficientAllowance(address spender, uint256 allowance, uint256 needed)",
  "error ERC20InsufficientBalance(address sender, uint256 balance, uint256 needed)",
  "error ERC20InvalidReceiver(address receiver)",
  "error ERC721IncorrectOwner(address sender, uint256 tokenId, address owner)",
  "error ERC721InsufficientApproval(address operator, uint256 tokenId)",
  "error ERC721InvalidOperator(address operator)",
  "error ERC721InvalidOwner(address owner)",
  "error ERC721InvalidReceiver(address receiver)",
  "error ERC721InvalidSender(address sender)",
  "error ERC721NonexistentToken(uint256 tokenId)",
  "error FailedCall()",
  "error OwnableUnauthorizedAccount(address account)",
  "error ReentrancyGuardReentrantCall()",
  // The ERC-8217 adapter.
  "error AttestationTargetZero()",
  "error AttestationTypeZero()",
  "error BoundAddressIsRegistry()",
  "error InvalidBoundAddress()",
  "error InvalidChainId()",
  "error InvalidOwnerOfResponse(address boundAddress, uint256 tokenId)",
  "error NonZeroTokenIdForAccount(address boundAddress, uint256 tokenId)",
  "error NotController(address account, uint256 agentId)",
  "error ReservedMetadataKey(string metadataKey)",
  "error UnknownAgent(uint256 agentId)",
  // The ERC-6551 registry and Tokenbound's AccountV3.
  "error AccountCreationFailed()",
  "error AccountLocked()",
  "error ExceedsMaxLockTime()",
  "error InvalidInput()",
  "error NotAuthorized()",
  "error OwnershipCycle()",
  // delegate.xyz and the ERC-8257 tool registry.
  "error MulticallFailed()",
  "error InvalidAccessPredicate(address predicate)",
  "error InvalidManifestHash()",
  "error InvalidMetadataURI()",
  "error NotToolCreator(uint256 toolId, address caller)",
  "error ToolIsDeregistered(uint256 toolId)",
  "error ToolNotFound(uint256 toolId)"
])
