# awakened-kit repository guide

awakened-kit is a pnpm workspace written in TypeScript 7 with Effect v4, laid out like the Effect
repository. Read this file before changing anything, then load the skills under [Skills](#skills)
that match the task.

## Product rules

- The SDK turns an NFT somebody already owns into an agent. It never needs a new collection.
- It has a Promise API and an Effect API with the same names, made from one implementation.
- It works without Awakened's backend. An app can bring its own name API.
- It is modular: every capability is a feature an app can leave out, add later or write itself.
- Calls that can share a transaction share one.

## Workspace map

- `packages/sdk`: `@awakened-fun/sdk`, Turn an NFT you already own into an Agent NFT
- `packages/widget`: `@awakened-fun/widget`, a button any website can embed to turn a visitor's NFT into an agent.
  A Lit custom element in a shadow root, with a WebGPU stage. Lit without decorators: Vite's oxc transform
  only handles the legacy kind, so use `static properties` and `declare` fields.
  Every setting starts in `Appearance.ts` and gets its default in `src/internal/look/resolve.ts`. `Awakening` in
  `src/internal/element/awakening.ts` holds the steps, and the site's `Actions` do what needs a wallet or a server.
  Load as little as possible, as late as possible: `AwakenButton.ts` is the button, the dialog and the stand-in picture (`poster.ts`), and imports
  `src/internal/element/flow.ts` and everything behind it when it is needed. `Loading.browser.test.ts` guards that.
  A `Style` is what an NFT wakes up from. Each is an entry in `src/internal/style/styles.ts` with a folder of its own beside it (`style/card`, `style/ice`), and its settings are a type of its own in `Appearance.ts`.
  What a finger does to it is in `src/internal/element/opening.ts`. No style imports another, and none looks or moves like another: the eyes are the card's.
  The ice is ray traced on one flat sheet (`style/ice/tracing.ts`), so its cost is its pixels: `src/internal/stage/pace.ts` draws fewer of them on a slow card.
  Each has a flat picture (`cover.ts`) that has to match its 3D one, because the one fades into the other.
  `src/internal/gpu` is the renderer: small, in WGSL, and it knows nothing of packs. `src/internal/stage` is what every style draws and moves with (`scene.ts`). There is no
  WebGL: a browser without WebGPU is told so before anybody connects. The device can be lost at any time, so nothing holds on to a
  texture or buffer of it but the class that can make it again.
  `src/internal/design` designs a look from an NFT's picture (`preset: "auto"`). A new pattern, material or light goes in `ingredients.ts` too.
  `Config.ts` has the client, the NFTs and the `Feature`s, and `src/internal/agent` makes the `Actions` from it with the SDK.
  `NftSource.ts` finds the NFTs a visitor can choose from: it is the widget's, not the SDK's. Only `src/internal/run.ts` runs effects.
  It is `private` until its first release: the release publishes every public package npm does not have yet.
- `packages/*`: publishable packages, each with its own public boundary.
- `ai-docs`: the guides and examples the SDK ships to coding agents, as in Effect. `src/` holds them, and `pnpm ai-docs`
  generates the committed `LLMS.md` files. A build copies them into the package as `AGENTS.md`, `CLAUDE.md` and `ai-docs/`
  (git-ignored). See `ai-docs/README.md`.
- `skills/awakened-kit/SKILL.md`: the skill users install (`npx skills add thenamespace/awakened-kit`). It points at the
  `AGENTS.md` in the package, so keep it short.
- `apps/*`: runnable applications (private).
- `apps/demo`: Awakened Studio, a TanStack Start app: every setting of the widget, live, with a pretend wallet. The studio and the site never send
  anything. "Testnet" (`src/testnet`) sends on Sepolia, and "Dashboard" (`src/dashboard`) sends real transactions on the mainnets.
  Never wake an NFT there to test it. API keys stay in `.env.local` and `src/server`,
  never in a `VITE_` variable. The server renders only the document and `src/Loading.tsx`: the rest needs a browser.
  `pnpm --filter @awakened-fun/demo dev`.
  `src/ui` holds the controls (Base UI and Tailwind): use them, never a plain browser control.
- `apps/worker`: a Cloudflare Worker that says which NFTs a wallet holds, which are awake, and serves their pictures (Effect `HttpApi`, KV, Workers Cache). Its endpoints are
  in `src/api`, `src/app.ts` is the whole API, and only `src/worker.ts` knows Cloudflare, so tests run in Node. One request cannot use
  another's I/O there, so each makes its own SDK client. OpenSea is optional and the SDK and widget never need the API. Never log a URL: Alchemy's
  have the key in them. Nothing deploys it but `pnpm --filter @awakened-fun/worker run deploy`, by hand.
- `scripts/`: the repository's tooling, one Effect CLI (`node scripts/bin.ts <command>`).
- `scratchpad/`: ad hoc probes: `scratchpad/<name>.ts`, run with `node`, deleted afterwards (git
  ignores everything there but its skeleton).
- `.changeset/`: pending release notes.

Dependencies point inward: apps depend on packages, packages never depend on apps.

## Commands

| Command               | What it does                                                                       |
| --------------------- | ---------------------------------------------------------------------------------- |
| `pnpm check`          | Everything CI runs but the chain and browser tests. Run it before every push.      |
| `pnpm typecheck`      | Type-check everything with tsrs (TypeScript 7 + Effect diagnostics)                |
| `pnpm lint`           | oxlint with Effect's rules (`lint:fix` applies fixes)                              |
| `pnpm format`         | Format with dprint (`format:check` only checks)                                    |
| `pnpm test`           | Run the unit and script tests once (`test:watch` for watch mode)                   |
| `pnpm test:chain`     | Run the chain tests: real contracts on local anvil chains (`devnet`)               |
| `pnpm test:browser`   | Run the widget's flow in Chromium, from the click to the name                      |
| `pnpm test:live`      | Read real agents on the four chains. Sends nothing; not part of CI                 |
| `pnpm build`          | `tsc -b`, then each package's build                                                |
| `pnpm circular`       | Fail on import cycles between modules                                              |
| `pnpm test:types`     | Type tests (`packages/*/typetest/*.tst.ts`) with tstyche                           |
| `pnpm test:docs`      | Run the `ts import.meta.vitest` examples in TSDoc                                  |
| `pnpm docs:check`     | Check TSDoc against the documentation rules                                        |
| `pnpm codegen`        | Regenerate the barrels, `exports` maps and version modules                         |
| `pnpm ai-docs`        | Regenerate the `LLMS.md` files of `ai-docs/` (`pnpm check` checks them)            |
| `pnpm api-parity`     | Check that each module's Promise and Effect files export the same names            |
| `pnpm api-snapshot`   | Write the public types to `packages/sdk/api-snapshot.txt` (`pnpm check` checks it) |
| `pnpm bundle-size`    | Check the built bundles against `packages/sdk/bundle/budgets.json`                 |
| `pnpm devnet:capture` | Capture the contracts the chain tests use from Ethereum again                      |
| `pnpm check:dist`     | Type-check the built declarations like a consumer                                  |
| `pnpm pack:check`     | Pack each package and check it with publint and attw                               |
| `pnpm network-watch`  | Check the SDK's contracts on the real chains. Weekly in CI                         |
| `pnpm changeset`      | Record a change to a published package                                             |

`node scripts/bin.ts reference --docs ../awakened-docs` writes the API reference of docs.awakened.fun from the TSDoc. Run it after a
release that changes the API, and commit the pages there. The guides are in that repository too, in `kit/`.

`pnpm typecheck:tsc` runs the official `tsc` and is for CI. Agents use `pnpm typecheck`.

## Validation

Use the narrowest validation that covers the change, then `pnpm check` before pushing:

| Change                         | Validation                                                                                                                         |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| Source or tests                | `pnpm lint:fix`, `pnpm format`, `pnpm test <file>`, `pnpm typecheck`                                                               |
| Reads and writes               | Also `pnpm test:chain`                                                                                                             |
| The widget's flow or loading   | Also `pnpm test:browser`                                                                                                           |
| Public API                     | Also `pnpm api-parity`, `pnpm docs:check`, `pnpm build && pnpm api-snapshot`, and `pnpm codegen` when a module is added or removed |
| Type-level behaviour           | `pnpm test:types <file>`, `pnpm typecheck`                                                                                         |
| TSDoc examples                 | `pnpm test:docs <file>`, `pnpm docs:check`                                                                                         |
| Exports, `package.json`, build | `pnpm build`, `pnpm check:dist`, `pnpm bundle-size`, `pnpm pack:check`                                                             |
| `ai-docs/`                     | `pnpm ai-docs`, `pnpm typecheck`, `pnpm test:chain packages/sdk/test/chain/AiDocs.chain.test.ts`                                   |
| Docs only                      | `pnpm format`                                                                                                                      |

Report every command you could not run.

## Tooling

Configuration lives at the root: `dprint.json`, `.oxlintrc.json`, `tsconfig.base.json` (compiler
options and the Effect language service), `tsconfig.packages.json` and `tsconfig.tests.json`
(project references), `vitest.config.ts`, `lefthook.yml`, `commitlint.config.ts`.

TypeScript is TypeScript 7 (tsgo), patched with the Effect language service by `pnpm install`
(`effect-tsgo patch`), so `pnpm typecheck` reports Effect diagnostics. Fix what they flag; silence
one only when the flagged pattern is the point, for the next line only
(`// @effect-diagnostics-next-line <rule>:off`). oxlint runs Effect's own rules
(`@effect-kit/oxc`) and this repository's (`scripts/oxlint/`): import modules (`effect/Effect`), not
barrels; relative imports end in `.ts`; `Array<T>`, not `T[]`. Never disable a rule file-wide.

Packages export their source during development (`"./*": "./src/*.ts"`) and their build when
published (`publishConfig.exports` → `dist`), so tests and type checks never need a build. Builds
are `tsc -b` plus Babel's pure-call annotations, so bundlers tree-shake them like Effect.

## The SDK

`packages/sdk` follows ensforge's SDK (`thenamespace/ensforge`): the same file names, client, writes and errors, so a
fix there ports here.

- `src/<Module>.ts` is the Promise API and `src/effect/<Module>.ts` its Effect twin. Both call one implementation in
  `src/internal/`. Only `src/internal/run.ts` runs effects.
- `Wagmi.ts` stays out of the barrels, so an app without wagmi never loads it, and so do the modules few
  apps need: `Budget.ts`, `Claim.ts`, `Jobs.ts` and `JobError.ts`, `NftWalletAccess.ts`, `OpenSea.ts`, `Risk.ts`, `Sale.ts`
  and `SaleError.ts`, and `Skills.ts` and `SkillError.ts`. Examples import them whole: `import * as Sale from "@awakened-fun/sdk/Sale"`. A barrel leaves modules out with `// @barrel(*.ts, !Claim.ts, !Wagmi.ts)`.
- A function's `ErrorType`, in its namespace, lists what it can fail with, and its implementation uses it. The Effect twin
  has the same `ErrorType` in a namespace of its own. Never return the whole `AwakenedError` union. Translate a failed
  read with `fromRead` and a failed call with `fromViem` (`src/internal/errors/fromViem.ts`).
- A Promise function that can fail without waiting, such as `Nft.parse`, throws. Its Effect twin returns a `Result`. No
  `...Unsafe` names.
- The API is frozen. `packages/sdk/api-snapshot.txt` has the public types, and a change to it needs a changeset and a reason. A
  `stable` name does not change before the next major version.
- `@stability`: `stable` when the contracts are live and we would not design it differently, `unstable` when it depends on a
  service, a third-party type or a design that can still change, `experimental` when its standard is a draft without an
  official contract. `ai-docs/src/13_reference/01_stability` lists the modules, so change both.
  A `stable` export cannot expose a less stable type: `apiStabilityLeak` fails the type check.
- Names: a module or function says the job in normal words (`Identity.setFileUrl`), a value keeps the standard's word when
  it is clear (`agentId`, `ubid`), and a name developers say already stays (`X402`). The docs of a function name its ERC
  and contract function, and `ai-docs/src/13_reference/02_calls` lists them, so a search for `setAgentURI` finds it.
- Values: a string value is in kebab case (`past-holder`), a field in camel case (`pastHolder`), and a code in upper snake case
  (`NOT_HOLDER`). A word of another standard stays as it is, such as x402's `insufficient_funds`.
- Lists: a function that always gives everything returns an array. One that can miss some returns `items` with `isComplete`,
  and one with pages returns `items` with `cursor`.
- A public function is `Effect.fn("Module.name")`. `Write.send` gives each write a span named by its `operation`.
- An app's own Effects (`Write.via`, `Name.Issuer`, `Sale.Orders`) are generic in their errors, which pass through as they are.
- A module imports the `internal/` folder of its own feature or the root one, never another feature's.

## Repository scripts

Every repository script is a command of the Effect CLI in `scripts/`: `scripts/commands/<name>.ts`,
registered in `scripts/cli.ts` and run as `node scripts/bin.ts <name>` (root `package.json` scripts
call it). No JavaScript under `scripts/`: `pnpm lint` fails on `.js`/`.mjs`/`.cjs` files there.

- Keep commands thin: flags and wiring in the command, logic in exported functions that
  `scripts/test/<name>.test.ts` tests with real temporary folders (`FileSystem.makeTempDirectoryScoped`).
- Fail with the CLI's errors (`CheckFailed` for problems found, `ToolFailed` for a tool that failed);
  `scripts/bin.ts` reports them and sets the exit code. Run other tools through the `Tools` service.
- Config files (`vitest.config.ts`, `commitlint.config.ts`) are plain TypeScript: their tools load
  them.

## Dependencies

- Root and development dependencies are exact versions; published packages declare ranges
  (`^4.2.1`) for `dependencies` and `peerDependencies`. `effect` is a peer of every library.
- The pnpm catalog holds versions more than one package.json uses.
- New releases must be a day old before they install (`minimumReleaseAge`), except `effect`,
  `@effect/*` and `@effect-kit/*`. Dependency install scripts are denied unless listed in
  `allowBuilds`.

## Code guidelines

Load the `effect-conventions` skill before writing or reviewing code.

- Name things for what they are in the domain, consistently: one name per concept.
- Use what exists before writing a helper: Effect (`Array`, `String`, `Option`, `Schema`,
  `Predicate`, …), then the workspace's own modules. Never create catch-all `utils` or `helpers`.
- Inline one-off logic; extract only substantial or reused logic into a specifically named module.
- Every export of a published package has TSDoc with `@since`, `@category` and `@stability`, and
  examples as `**Example** (Title)` sections with a `ts import.meta.vitest` fence.
- Comments explain why, not what.

## Tests

Tests live in each package's `test/` folder and use `@effect/vitest` (`it.effect`, `assert`), never
`vitest` directly. Write the tests a behaviour needs: the documented contract, its failure cases and
regressions; leave what the type checker proves to `typetest/`. The landmines testing rules are
enforced: no test doubles (use real implementations, test layers, MSW for the network), no fixed
sleeps (`TestClock`, or await a signal), no polling races, and no retries or raised timeouts.

- `test/live/` reads real agents through public servers. Run it after a change to reads, `AdapterScan` or `Agent.verify`.
- `test/unit/` needs no chain. `test/chain/*.chain.test.ts` runs on the chains `test/devnet/index.ts` declares, and
  needs anvil 1.10.1 or later (`foundryup --install v1.10.1`).
- `packages/widget/test/browser/*.browser.test.ts` runs the widget in a real Chromium (`pnpm exec playwright install chromium`), without
  movement. Import `page` and `userEvent` from `vitest/browser`.
- The agent contracts in those chains come from Ethereum: `test/devnet/captured/`, written by `pnpm devnet:capture` and
  committed. Capture again only to add a contract or move the block, both in `test/devnet/`.

## Commits and pull requests

Conventional Commits with kebab-case scopes (`feat(core): add retries`); commitlint checks commits
and the `PR title` workflow checks PR titles, because PRs are squash-merged.
Add a changeset for every change a consumer of a published package can observe.

## Skills

Installed globally (`npx skills add envoy1084/skills`); repository-specific skills go in
`.agents/skills/`.

| Skill                 | Load it when                                               |
| --------------------- | ---------------------------------------------------------- |
| `effect-conventions`  | Writing, reviewing, documenting or testing any Effect code |
| `package-development` | Adding, renaming or publishing a workspace package         |
| `dependencies`        | Adding, upgrading or removing a dependency                 |
| `changesets`          | A change affects a published package                       |

## Learning more about Effect

Before writing Effect code, read `node_modules/effect/AGENTS.md` completely and follow its links
when needed. For anything it does not cover, search `node_modules/effect/src`. Never rely on
Effect v3 knowledge.
