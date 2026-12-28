# Contributing to awakened-kit

Thanks for helping improve awakened-kit. Bug fixes, features, tests and documentation are all welcome.

## Prerequisites

- Node.js 26 (pinned in `.node-version`; packages support Node.js 22.19 and later)
- pnpm 12 (pinned in `package.json`)
- [Foundry](https://getfoundry.sh) 1.10.1 or later, for the chain tests: `foundryup --install v1.10.1`
- Chromium, for the browser tests: `pnpm exec playwright install chromium`

## Setup

```sh
pnpm install
```

`pnpm install` installs the Git hooks (lefthook) and patches TypeScript 7 with the
[Effect language service](https://github.com/Effect-TS/tsgo), so type checking reports Effect
diagnostics. In VS Code, install the recommended extensions (dprint, Oxc, Vitest and TypeScript
Native Preview).

## Repository structure

```text
packages/sdk/   @awakened-fun/sdk: Turn an NFT you already own into an Agent NFT
packages/widget/ @awakened-fun/widget: A button any website can embed to turn a visitor's NFT into an agent
packages/       Publishable packages
apps/           Runnable applications (private)
scripts/        Repository scripts
scratchpad/     Ad hoc probes (ignored by git)
.changeset/     Pending release notes
```

Keep changes within the package that owns the behaviour.

The SDK's API is frozen. `pnpm check` fails when a public type changes without a new `packages/sdk/api-snapshot.txt`. Open an
issue first when your change needs one, and explain in its changeset what users have to do.

## Checks

Run everything CI runs before opening a pull request:

```sh
pnpm check
pnpm test:chain
pnpm test:browser
```

| Command             | What it does                                                             |
| ------------------- | ------------------------------------------------------------------------ |
| `pnpm format`       | Format with dprint                                                       |
| `pnpm lint:fix`     | Apply oxlint's automatic fixes                                           |
| `pnpm typecheck`    | Type-check with the Effect language service                              |
| `pnpm test`         | Run the tests once (`pnpm test:watch` to watch)                          |
| `pnpm test:chain`   | Run the tests on local chains                                            |
| `pnpm test:browser` | Run the widget's flow in Chromium                                        |
| `pnpm build`        | Build every package                                                      |
| `pnpm test:types`   | Run the type tests                                                       |
| `pnpm test:docs`    | Run the examples in the TSDoc                                            |
| `pnpm docs:check`   | Check the TSDoc                                                          |
| `pnpm codegen`      | Regenerate the barrels and the `exports` maps                            |
| `pnpm api-parity`   | Check that both APIs export the same names                               |
| `pnpm api-snapshot` | Write the public types to `packages/sdk/api-snapshot.txt`, after a build |
| `pnpm ai-docs`      | Regenerate the guides from `ai-docs/src`                                 |
| `pnpm bundle-size`  | Check bundle sizes against their budgets, after a build                  |
| `pnpm pack:check`   | Check the packed packages with publint and attw                          |

The Git hooks format and lint staged files on commit, check the commit message, and run lint, type
checking and tests before a push.

## Tests

Each package keeps its tests in `test/`, written with `@effect/vitest`. Packages export their
source during development, so tests need no build.

The chain tests in `packages/sdk/test/chain/` run the real contracts on local chains with
[devnet](https://www.npmjs.com/package/devnet). The contracts are captured from Ethereum and committed, so the tests
need anvil but no RPC.

The browser tests in `packages/widget/test/browser/` press the widget's button in Chromium and follow it to the end. They need no
network.

## Commits and pull requests

Use [Conventional Commits](https://www.conventionalcommits.org) with an optional kebab-case scope:

```text
feat(core): add retries to the client
fix(web): keep the search query on reload
docs: explain the release workflow
```

Pull requests are squash-merged, so the PR title becomes the commit and must follow the same format
(checked by the `PR title` workflow). Keep each pull request to one change and fill in the template.

## Changesets

Add a changeset for every change a consumer of a published package can observe:

```sh
pnpm changeset
```

Pick the packages and the bump (`patch` for fixes, `minor` for features, `major` for breaking
changes; before 1.0.0 breaking changes are `minor`) and write one sentence for the changelog. Tests,
docs, tooling and private packages need no changeset.

## Releases

Maintainers release from `main` by dispatching the `Release` workflow:

1. With pending changesets, it opens (or updates) the `chore(release): version packages` PR.
2. Merging that PR and dispatching again checks the repository, packs the packages, verifies the
   tarballs (`pnpm release:check`: publint, attw, a clean install that imports every entry point
   and runs every bin), and publishes those exact tarballs with npm provenance, then tags and
   creates GitHub releases.
3. Once npm serves the versions, dispatch `Release smoke` with the IDs from the release summary: it
   compares the published packages and their provenance with the verified tarballs.

The workflow defaults to a dry run, which versions and verifies inside the runner and publishes
nothing.

### Betas

To try a version before it is final, run `pnpm changeset pre enter beta` and commit `.changeset/pre.json`. The same steps then
release `0.2.0-beta.0`, `beta.1` and so on, under npm's `beta` tag, and `npm install` keeps giving the last final version. For the
final version, run `pnpm changeset pre exit`, commit it and release again.

### First release of a package

The repository has to be public: npm makes no provenance for a private one. npm trusted publishing (OIDC, no npm token) can only
be configured for a package that exists:

1. Publish a placeholder once, by hand, under a separate tag:
   `npm publish --access public --tag bootstrap` from a folder containing only a `package.json`
   with the package's `name`, `"version": "0.0.0"`, `license` and `repository`.
2. In the repository settings, make the environment `npm` (Environments): allow only the branch `main` to deploy, and
   require a reviewer. It is what keeps another branch from publishing.
3. In the repository settings, allow GitHub Actions to create pull requests (Actions → General).
4. On npmjs.com, add a trusted publisher to the package: GitHub Actions, this repository, workflow
   `release.yml`, environment `npm`. Allow `npm publish`; leave `npm dist-tag` unchecked. It expires when nothing is
   published within 2 days, so do this last.
5. After the release, run `npm dist-tag ls <package>`. When `latest` is the placeholder, move it:
   `npm dist-tag add <package>@<version> latest`.

## License

By contributing, you agree that your contributions are licensed under the
[Apache License 2.0](./LICENSE).
