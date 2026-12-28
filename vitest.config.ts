import { playwright } from "@vitest/browser-playwright"
import { devnet } from "devnet/vitest/plugin"
import * as path from "node:path"
import { defineConfig, mergeConfig, type ViteUserConfig } from "vitest/config"

export const exclude = [
  "**/.*/**",
  "**/node_modules/**",
  "**/dist/**",
  "**/typetest/**",
  "**/coverage/**",
  "**/test/fixtures/**",
  "**/*.d.ts",
  "**/*.config.*",
  "**/vitest.*"
]

const shared: ViteUserConfig = {
  server: { watch: { ignored: exclude } },
  resolve: { tsconfigPaths: true },
  test: {
    exclude,
    passWithNoTests: true,
    setupFiles: [path.join(import.meta.dirname, "vitest.setup.ts")],
    include: ["test/**/*.test.{ts,tsx}"]
  }
}

// `mergeConfig` concatenates arrays, so a project's own `include` replaces the shared one afterwards, as in Effect.
const project = (name: string, directory: string, config: ViteUserConfig = {}) => {
  const merged = mergeConfig(shared, mergeConfig({ root: directory, test: { name } }, config))
  if (config.test?.include !== undefined) merged.test!.include = [...config.test.include]
  return merged
}

export default defineConfig({
  test: {
    passWithNoTests: true,
    projects: [
      project("scripts", "scripts"),
      project("@awakened-fun/sdk", "packages/sdk", { test: { include: ["test/unit/**/*.test.ts"] } }),
      project("@awakened-fun/widget", "packages/widget", { test: { include: ["test/unit/**/*.test.ts"] } }),
      project("@awakened-fun/worker", "apps/worker", { test: { include: ["test/unit/**/*.test.ts"] } }),
      // The widget's flow needs a dialog, WebGL and Web Audio, so it runs in a real browser. `pnpm test` leaves it out.
      project("@awakened-fun/widget/browser", "packages/widget", {
        test: {
          include: ["test/browser/**/*.browser.test.ts"],
          setupFiles: ["test/browser/setup.ts"],
          // Each draws in 3D, and two at once take turns on the same processor.
          fileParallelism: false,
          browser: {
            enabled: true,
            headless: true,
            // A small window: these machines draw without a graphics card.
            viewport: { width: 320, height: 440 },
            screenshotFailures: false,
            // Without movement nothing has to be waited for.
            provider: playwright({ contextOptions: { reducedMotion: "reduce" } }),
            instances: [{ browser: "chromium" }]
          }
        }
      }),
      // Chain tests run on devnet, one per worker, so they need anvil. `pnpm test` leaves them out.
      project("@awakened-fun/sdk/devnet", "packages/sdk", {
        plugins: [devnet({ config: "./test/devnet/index.ts", export: "Local", slots: 2 })],
        test: { include: ["test/chain/**/*.chain.test.ts"], sequence: { groupOrder: 1 } }
      }),
      // On the SDK's chains, which have the real collections in them.
      project("@awakened-fun/widget/devnet", "packages/widget", {
        plugins: [devnet({ config: "../sdk/test/devnet/index.ts", export: "Local", slots: 2 })],
        test: { include: ["test/chain/**/*.chain.test.ts"], sequence: { groupOrder: 1 } }
      })
    ]
  }
})
