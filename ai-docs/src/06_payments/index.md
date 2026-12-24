---
title: "Paying and getting paid"
description: "x402: pay for a web request, sell one, check who gets the money, and pay for an MCP tool."
---

A server that speaks [x402](https://www.x402.org) answers 402 and names a price. The payer signs a transfer of a token
such as USDC (ERC-3009) and needs no ETH.

- **It pays once.** `PaymentError` (`PaymentUnclear`) means that the answer got lost: ask `X402.wasUsed(awakened, { chainId,
  ...error.reason })` before you pay again.
- `payer: nft` pays from the NFT's own wallet, once that exists, with its holder's signature. This is experimental: a
  facilitator can refuse a payer that is a contract, and nothing is paid then.
- A server that asks for more than `limit` fails with `OverLimit`, and nothing is signed.
- The SDK signs and checks payments, and moves no money for a seller. A facilitator does, or your own server when it sends the
  signed `transferWithAuthorization` to the token.
- Payers look for your server in the agent's file, so add `X402.toService({ url })` to its `services`.
- To be paid at another address, let the agent's payment address sign for it with `X402.delegatePayee`, and list the payee in
  the file: `X402.toService({ url, payees: [{ chainId: 1, payTo: treasury }] })`.
- [USDC's addresses](../13_reference/03_addresses/LLMS.md) are listed in the reference.

## Paying for an MCP tool

A tool that costs money answers with its price. Sign the payment with `X402.pay`, and call the tool again, once:

```ts
const call = { name: "answer", arguments: { question: "e4 or d4?" } }
const result = await client.callTool(call)
const required = result.structuredContent as X402.PaymentRequired | undefined
if (result.isError && required?.accepts !== undefined) {
  const { payload } = await X402.pay(awakened, { required, limit: { token: usdc, amount: 100_000n } })
  await client.callTool({ ...call, _meta: { "x402/payment": payload } })
}
```
