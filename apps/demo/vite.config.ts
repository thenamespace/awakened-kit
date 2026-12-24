import tailwindcss from "@tailwindcss/vite"
import { tanstackRouter } from "@tanstack/router-plugin/vite"
import react from "@vitejs/plugin-react"
import { defineConfig, loadEnv } from "vite"

import { proxyOf } from "./proxy.ts"

export default defineConfig(({ mode }) => {
  // Without the prefix that would put them in the page.
  const keys = loadEnv(mode, import.meta.dirname, ["ALCHEMY_API_KEY", "OPENSEA_API_KEY"])

  return {
    plugins: [tanstackRouter({ target: "react", autoCodeSplitting: true }), react(), tailwindcss()],
    // The page only learns which of them there are.
    define: {
      "import.meta.env.VITE_HAS_ALCHEMY": JSON.stringify(Boolean(keys["ALCHEMY_API_KEY"])),
      "import.meta.env.VITE_HAS_OPENSEA": JSON.stringify(Boolean(keys["OPENSEA_API_KEY"]))
    },
    // `vite preview` uses it too.
    server: { proxy: proxyOf(keys) }
  }
})
