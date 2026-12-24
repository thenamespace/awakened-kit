# AI docs

`LLMS.md` is generated from `ai-docs/src`. `@awakened-fun/sdk` ships it as `AGENTS.md` and `CLAUDE.md`, with this folder
beside it as `ai-docs/`. Links in `LLMS.md` are relative to the package root, where `AGENTS.md` lands.

## Add content

1. Add or update markdown in `ai-docs/src/**/index.md` for the text of a section.
2. Add examples as `.ts` files in the same folder.
3. Run `pnpm ai-docs` to generate `LLMS.md` again, and commit it. `pnpm check` fails when it is stale.

## Source files

- Number the files and folders to order them (`01_`, `10_`).
- A file whose name starts with `0` is in `LLMS.md` with its code. Other files become a link with their description, under
  "More examples".
- Start each example with a JSDoc block: `@title`, then a description of when to use it.
- The `index.md` of a top-level section starts with its `##` heading.

## Guides

A section that would add a lot to `LLMS.md` is a guide of its own. Add frontmatter to the folder's `index.md`:

```md
---
title: "Using the NFT's wallet"
description: "Sending, signing, sponsored gas, locks, a key for the agent, and spending limits."
---

Text for the guide.
```

`pnpm ai-docs` then writes the section to `LLMS.md` in that folder, and its parent links to it. Links inside a guide are
relative to the guide. Do not edit the `LLMS.md` files.

## Examples

Read a few in `ai-docs/src` first, to keep one style. An example shows how the API is used in a real application, and its
comments say why.

- Use the Promise API, unless the example is about the Effect API.
- Export it as `program`, a function of the client, the NFT and what else it needs, that returns a Promise. Make the client
  inside only when the example is about making one.
- Read RPC URLs and keys from the environment.
- Use public contracts and generated accounts only.

`pnpm typecheck` checks every example, and `pnpm test:chain` runs them on a local chain. The `setups` map in
`packages/sdk/test/chain/AiDocs.chain.test.ts` gives an example an agent or other arguments, or says what the local chain
lacks, and the example is only type-checked then.
