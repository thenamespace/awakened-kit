import * as path from "node:path"
import { defineConfig } from "vitest/config"

import { exclude } from "./vitest.config.ts"

// The live lane: the SDK's reads against real agents on Ethereum, Base and Robinhood, through public RPCs and
// Adapterscan. It sends nothing and needs no key. It depends on servers of others, so it is never part of `pnpm check`
// or CI.
export default defineConfig({
  test: {
    projects: [
      {
        resolve: { tsconfigPaths: true },
        test: {
          exclude,
          name: "@awakened-fun/sdk/live",
          root: "packages/sdk",
          include: ["test/live/**/*.live.test.ts"],
          setupFiles: [path.join(import.meta.dirname, "vitest.setup.ts")]
        }
      }
    ]
  }
})
