---
title: "Finding and checking agents"
description: "Lists of NFTs, search by holder, collection or words, whether an agent is what it says, its file and servers, and events."
---

`Agent` reads agents, `Endpoints` finds where they can be reached, and `Event` follows what happens to them.

A search needs the client's indexer, and the chain confirms every agent it names. An agent the chain does not confirm is
left out, such as one whose NFT the holder sold. So a page can have fewer agents than `limit`, or none: only a `cursor` of
`null` means that it was the last.

## Events

`Event.watch` and `Event.get` work for one NFT, a collection or a chain:

| `type`             | `event`, the contract's own name       | Emitted by  |
| ------------------ | -------------------------------------- | ----------- |
| `registered`       | `AgentBound`                           | The adapter |
| `file-changed`     | `AgentURISet`                          | The adapter |
| `payments-changed` | `AgentWalletSet` or `AgentWalletUnset` | The adapter |
| `metadata-changed` | `MetadataSet`                          | The adapter |
| `holder-changed`   | `Transfer`                             | The NFT     |

- An event counts once 2 blocks follow it. `confirmations` changes that.
- Transfers come for an NFT and for a collection, not for a whole chain.
- Both read logs from your RPC. Public ones limit that, so use your own for long ranges.
