# awakened-kit

TypeScript SDK that turns an NFT you already own into an onchain agent, with a Promise API and an Effect API.

## Packages

| Package                                         | Description                                       |
| ----------------------------------------------- | ------------------------------------------------- |
| [`@awakened-fun/sdk`](./packages/sdk/README.md) | Turn an NFT you already own into an onchain agent |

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
