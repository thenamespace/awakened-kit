import { Command } from "effect/cli"

import { aiDocs, copyAiDocsCommand } from "./commands/aiDocs.ts"
import { apiParity } from "./commands/apiParity.ts"
import { apiSnapshot } from "./commands/apiSnapshot.ts"
import { bundleSize } from "./commands/bundleSize.ts"
import { circular } from "./commands/circular.ts"
import { clean } from "./commands/clean.ts"
import { codegenCommand } from "./commands/codegen.ts"
import { devnetCapture } from "./commands/devnetCapture.ts"
import { distTypes } from "./commands/distTypes.ts"
import { lint } from "./commands/lint.ts"
import { networkWatch } from "./commands/networkWatch.ts"
import { packCheck } from "./commands/packCheck.ts"
import { reference } from "./commands/reference.ts"
import { release } from "./commands/release.ts"

/** `node scripts/bin.ts <command>`: the repository's tooling, run from the repository root. */
export const cli = Command.make("scripts").pipe(
  Command.withDescription("Repository tooling for awakened-kit, run from the repository root"),
  Command.withSubcommands([
    aiDocs,
    copyAiDocsCommand,
    apiParity,
    apiSnapshot,
    bundleSize,
    circular,
    clean,
    codegenCommand,
    devnetCapture,
    lint,
    distTypes,
    networkWatch,
    packCheck,
    reference,
    release
  ])
)
