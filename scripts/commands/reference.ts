import { Console, Effect, FileSystem, Path, Schema } from "effect"
import { Command, Flag } from "effect/cli"

import { SetupError } from "../errors.ts"
import { Model } from "../reference/model.ts"
import { writeReference } from "../reference/write.ts"
import { Tools } from "../services/Tools.ts"

const modelFile = ".data/jsdocs.json"
const repository = "https://github.com/thenamespace/awakened-kit"

/** `reference --docs <folder>`: the API reference on the docs site, a page for each module of the SDK. */
export const reference = Command.make(
  "reference",
  {
    docs: Flag.String("docs").pipe(Flag.withDescription("The folder of the docs site, a clone of awakened-docs"))
  },
  Effect.fn("reference")(
    function*({ docs }) {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const tools = yield* Tools

      // It writes the model only when the sources changed.
      yield* tools.run("pnpm", ["exec", "effect-kit-jsdocs"])
      const model = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(Model))(yield* fs.readFileString(modelFile))
      const count = yield* writeReference({ root: process.cwd(), docs: path.resolve(docs), model, repository })

      yield* Console.log(`reference: wrote ${count} modules`)
    },
    Effect.catchTags({
      PlatformError: (cause) => SetupError.make({ message: String(cause) }),
      SchemaError: (cause) => SetupError.make({ message: String(cause) })
    })
  )
).pipe(Command.withDescription("Write the SDK's API reference to the docs site"))
