---
"@awakened-fun/sdk": patch
---

The README and the guides install the SDK without `effect`, which only Yarn needs to be told about. They point to
`Indexer.fromPromise` for an index of your own, instead of the constructor that takes Effect functions.
