import { parseAbi } from "viem"

/**
 * An NFT on Ethereum the captured chain copies. Tests take it from its holder (`holdNft`) before they use it.
 *
 * @internal
 */
export const nft = { address: "0xBC4CA0EdA7647A8aB7C2061c2E118A18a936f13D", tokenId: 2222n } as const

/**
 * The calls the tests make on the agent contracts and on the NFTs they are made for.
 *
 * @internal
 */
export const agentAbi = parseAbi([
  "function register(uint8 standard, address token, uint256 tokenId, string agentURI) returns (uint256 agentId)",
  "function isController(uint256 agentId, address account) view returns (bool)",
  "function createAccount(address implementation, bytes32 salt, uint256 chainId, address token, uint256 tokenId) returns (address)",
  "function account(address implementation, bytes32 salt, uint256 chainId, address token, uint256 tokenId) view returns (address)",
  "function owner() view returns (address)",
  "function ownerOf(uint256 tokenId) view returns (address)",
  "function tokenURI(uint256 tokenId) view returns (string)",
  "function transferFrom(address from, address to, uint256 tokenId)",
  "event Transfer(address indexed from, address indexed to, uint256 indexed tokenId)"
])
