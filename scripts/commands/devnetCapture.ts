import { Console, Effect, FileSystem, Path } from "effect"
import { Command } from "effect/cli"

import { SetupError } from "../errors.ts"
import { Tools } from "../services/Tools.ts"

const sdk = "packages/sdk"
const captured = `${sdk}/test/devnet/captured`

/**
 * `devnet-capture`: copies what `packages/sdk/test/devnet/capture.ts` samples on Ethereum into the state file the chain
 * tests start from. It needs anvil and an archive RPC: `AWAKENED_ETHEREUM_RPC_URL`, or a public one.
 */
export const devnetCapture = Command.make("devnet-capture", {}, () =>
  Effect.gen(function*() {
    const fs = yield* FileSystem.FileSystem
    const path = yield* Path.Path
    const tools = yield* Tools

    const out = yield* fs.makeTempDirectoryScoped({ prefix: "awakened-capture-" })
    yield* tools.run(
      "pnpm",
      ["exec", "devnet", "capture", "test/devnet/capture.ts", "--export", "CaptureSource", "--out", out],
      { cwd: sdk, inherit: true }
    )
    const [layer] = yield* fs.readDirectory(out)
    if (layer === undefined) return yield* SetupError.make({ message: "devnet capture wrote no state" })

    yield* fs.makeDirectory(captured, { recursive: true })
    for (const extension of ["state.json.gz", "state.manifest.json"]) {
      yield* fs.copyFile(path.join(out, layer, `layer.${extension}`), path.join(captured, `ethereum.${extension}`))
    }
    yield* Console.log(`devnet-capture: wrote ${captured}/ethereum.state.json.gz`)
  }).pipe(
    Effect.scoped,
    Effect.catchTags({ PlatformError: (cause) => SetupError.make({ message: String(cause) }) })
  )).pipe(
    Command.withDescription("Copy the agent contracts and the state the chain tests need from Ethereum")
  )
