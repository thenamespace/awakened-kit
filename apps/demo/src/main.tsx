import { AwakenButton } from "@awakened-fun/widget"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { createRouter, RouterProvider } from "@tanstack/react-router"
import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { WagmiProvider } from "wagmi"

import { PlaygroundProvider } from "./playground/Playground.tsx"
import { routeTree } from "./routeTree.gen.ts"
import "./styles.css"
import { wagmiConfig } from "./wallet/config.ts"

AwakenButton.define()

const router = createRouter({ routeTree })
const queryClient = new QueryClient()

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router
  }
}

const root = document.querySelector("#root")
if (root !== null) {
  createRoot(root).render(
    <StrictMode>
      <WagmiProvider config={wagmiConfig}>
        <QueryClientProvider client={queryClient}>
          <PlaygroundProvider>
            <RouterProvider router={router} />
          </PlaygroundProvider>
        </QueryClientProvider>
      </WagmiProvider>
    </StrictMode>
  )
}
