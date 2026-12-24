const agents = {
  identityRegistry: "0x7274e874ca62410a93bd8bf61c69d8045e399c02",
  reputationRegistry: "0x16e0fa7f7c56b9a767e34b192b51f921be31da34",
  adapter: "0x3d74ff0c1e0a78c5a291fa91f82f15bd54335231"
}

/**
 * The code behind each contract that its owner can replace (ERC-1967), by deployment, as the SDK was last checked against it.
 * A contract that is not here cannot be replaced.
 */
export const implementations: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  ethereum: { ...agents, universalResolver: "0xcffd2ae680cd110d28739a70922636b5937b022b" },
  base: agents,
  robinhood: agents,
  sepolia: {
    ...agents,
    adapter: "0xab4188fa94aba7a6cf4605032ccd1be461406719",
    universalResolver: "0x6d80f2172cfdec5730fe683860c33d26fc42e6f1"
  }
}
