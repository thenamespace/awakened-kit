import { type Address, concatHex, encodeAbiParameters, type Hex, numberToHex, parseAbi, parseAbiParameters } from "viem"
import type { PrivateKeyAccount } from "viem/accounts"

/**
 * MetaMask's delegation contracts, version 1.3.0, at the same address on Ethereum, Base and Robinhood.
 *
 * @internal
 */
export const delegationContracts = {
  manager: "0xdb9B1e94B5b69Df7e401DDbedE43491141047dB3",
  /** What a MetaMask account runs after its upgrade (EIP-7702). */
  account: "0x63c0c19a282a1B52b07dD5a65b58948A07DAE32B",
  periodEnforcer: "0x474e3Ae7E169e940607cC624Da8A15Eb120139aB",
  valueEnforcer: "0x92Bf12322527cAA612fd31a0e810472BBB106A8F",
  timestampEnforcer: "0x1046bb45C8d673d4ea75321280DB34899413c069"
} as const

/** @internal */
export const delegationAbi = parseAbi([
  "struct Caveat { address enforcer; bytes terms; bytes args; }",
  "struct Delegation { address delegate; address delegator; bytes32 authority; Caveat[] caveats; uint256 salt; bytes signature; }",
  "function paused() view returns (bool)",
  "function getDomainHash() view returns (bytes32)",
  "function disableDelegation(Delegation delegation)"
])

const delegations = parseAbiParameters([
  "Delegation[]",
  "struct Delegation { address delegate; address delegator; bytes32 authority; Caveat[] caveats; uint256 salt; bytes signature; }",
  "struct Caveat { address enforcer; bytes terms; bytes args; }"
])

interface Budget {
  readonly spender: Address
  readonly token: Address
  readonly amount: bigint
  readonly period: number
  readonly start: number
  readonly expires: number
}

/**
 * The delegation MetaMask signs for an ERC-7715 budget, and the permission context it answers with.
 *
 * @internal
 */
export const signBudget = async (holder: PrivateKeyAccount, budget: Budget) => {
  const word = (value: bigint | number, size = 32) => numberToHex(value, { size })
  const unsigned = {
    delegate: budget.spender,
    delegator: holder.address,
    authority: `0x${"f".repeat(64)}`,
    caveats: [
      { enforcer: delegationContracts.valueEnforcer, terms: word(0), args: "0x" },
      {
        enforcer: delegationContracts.periodEnforcer,
        terms: concatHex([budget.token, word(budget.amount), word(budget.period), word(budget.start)]),
        args: "0x"
      },
      {
        enforcer: delegationContracts.timestampEnforcer,
        terms: concatHex([word(0, 16), word(budget.expires, 16)]),
        args: "0x"
      }
    ],
    salt: 1n
  } as const
  const signature: Hex = await holder.signTypedData({
    domain: { name: "DelegationManager", version: "1", chainId: 1, verifyingContract: delegationContracts.manager },
    types: {
      Delegation: [
        { name: "delegate", type: "address" },
        { name: "delegator", type: "address" },
        { name: "authority", type: "bytes32" },
        { name: "caveats", type: "Caveat[]" },
        { name: "salt", type: "uint256" }
      ],
      Caveat: [{ name: "enforcer", type: "address" }, { name: "terms", type: "bytes" }]
    },
    primaryType: "Delegation",
    message: unsigned
  })
  const delegation = { ...unsigned, signature }

  return { delegation, context: encodeAbiParameters(delegations, [[delegation]]) }
}
