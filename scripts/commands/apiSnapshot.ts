import { Array as Arr, Console, Effect, FileSystem, Path, String as Str } from "effect"
import { Command, Flag } from "effect/cli"
import { globSync } from "glob"

import { CheckFailed, SetupError } from "../errors.ts"
import { publishablePackages } from "../publishable.ts"

const snapshotFile = "api-snapshot.txt"

/**
 * A declaration file as the snapshot keeps it: every type, and of the comments only what each promises (`@stability`), so
 * better words in the docs change nothing.
 */
export const summarize = (declarations: string): string =>
  Str.trim(
    declarations
      .replace(/^([ \t]*)\/\*\*[\s\S]*?\*\/\n/gmu, (comment, indent: string) => {
        const stability = /@stability (\w+)/u.exec(comment)?.[1]

        return stability === undefined ? "" : `${indent}// ${stability}\n`
      })
      .replace(/^\/\/# sourceMappingURL=.*$/gmu, "")
  )

// The built declarations of a package's public modules. Its barrels only list them. The source says which modules there are:
// a build keeps the output of a module that was renamed.
const snapshotOf = Effect.fn("apiSnapshot.snapshotOf")(function*(dir: string) {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path

  const modules = Arr.map(
    globSync(["*.ts", "effect/*.ts"], { cwd: path.join(dir, "src"), posix: true }).sort(),
    Str.replace(/\.ts$/u, "")
  )
  if (!(yield* fs.exists(path.join(dir, "dist")))) {
    return yield* SetupError.make({ message: `${dir}: no declarations; run \`pnpm build\`` })
  }

  const parts = yield* Effect.forEach(modules, (module) =>
    Effect.map(
      fs.readFileString(path.join(dir, "dist", `${module}.d.ts`)),
      (declarations) => `=== ${module}\n\n${summarize(declarations)}\n`
    ))

  return Arr.join(parts, "\n")
})

// The modules whose part of the snapshot is not the same.
const changedModules = (before: string, after: string): ReadonlyArray<string> => {
  const modulesOf = (snapshot: string) =>
    new Map(Arr.map(snapshot.split(/^=== /mu).slice(1), (part) => [part.slice(0, part.indexOf("\n")), part.trim()]))
  const [old, current] = [modulesOf(before), modulesOf(after)]

  return Arr.filter(Arr.dedupe([...old.keys(), ...current.keys()]), (name) => old.get(name) !== current.get(name))
}

/**
 * Writes the public types of each publishable package to its `api-snapshot.txt`. With `check`, writes nothing and fails
 * naming the modules that changed: then the change to the API is one somebody meant, and sees in the review.
 */
export const snapshotApi = Effect.fn("apiSnapshot")(
  function*(options: { readonly root: string; readonly check: boolean }) {
    const fs = yield* FileSystem.FileSystem
    const path = yield* Path.Path

    const problems: Array<string> = []
    for (const { dir, name } of yield* publishablePackages(options.root)) {
      const file = path.join(dir, snapshotFile)
      const after = yield* snapshotOf(dir)
      const before = (yield* fs.exists(file)) ? yield* fs.readFileString(file) : ""
      if (before === after) continue
      if (options.check) {
        problems.push(...Arr.map(changedModules(before, after), (module) => `${name}/${module} changed`))
      } else yield* fs.writeFileString(file, after)
    }

    if (problems.length > 0) {
      return yield* CheckFailed.make({
        check: "api-snapshot --check",
        problems: [...problems, "if you meant it, run `pnpm build && pnpm api-snapshot`, and add a changeset"]
      })
    }

    return yield* Console.log(`api-snapshot: ${options.check ? "up to date" : "wrote"}`)
  },
  Effect.catchTags({
    PlatformError: (cause) => SetupError.make({ message: String(cause) }),
    SchemaError: (cause) => SetupError.make({ message: String(cause) })
  })
)

/** `api-snapshot [--check]`: the public types of each package, in a file that a review shows. Run it after `pnpm build`. */
export const apiSnapshot = Command.make(
  "api-snapshot",
  {
    check: Flag.Boolean("check").pipe(
      Flag.withDefault(false),
      Flag.withDescription("Fail when the public types differ from the snapshot instead of writing it")
    )
  },
  ({ check }) => snapshotApi({ root: process.cwd(), check })
).pipe(Command.withDescription("Write the public types of each package to its api-snapshot.txt"))
