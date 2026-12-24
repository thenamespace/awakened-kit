# awakened-kit

TypeScript SDK that turns an NFT you already own into an onchain agent, with a Promise API and an Effect API.

The SDK is in beta: `pnpm add @awakened-fun/sdk@beta viem effect`.

## Packages

| Package                                         | Description                                       |
| ----------------------------------------------- | ------------------------------------------------- |
| [`@awakened-fun/sdk`](./packages/sdk/README.md) | Turn an NFT you already own into an onchain agent |

## Agent skill

Install the skill, so your coding agent uses the SDK and the guides that come with the installed version:

```sh
npx skills add thenamespace/awakened-kit
```

The same guides are in [`ai-docs/LLMS.md`](./ai-docs/LLMS.md).

## Development

Requires Node.js 26 (`.node-version`), pnpm 12, and [Foundry](https://getfoundry.sh) for the chain tests.

```sh
pnpm install
pnpm check
pnpm test:chain
```

See [CONTRIBUTING.md](./CONTRIBUTING.md) for the workflow and [SECURITY.md](./SECURITY.md) to
report a vulnerability.

## License

[Apache-2.0](./LICENSE)
