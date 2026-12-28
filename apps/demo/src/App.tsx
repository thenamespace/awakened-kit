import { AwakenButton, AwakenPack } from "@awakened-fun/widget"
import { Tooltip } from "@base-ui/react/tooltip"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { Outlet } from "@tanstack/react-router"
import { useState } from "react"
import { WagmiProvider } from "wagmi"

import { Header } from "./Header.tsx"
import { CodeDialog } from "./panels/CodeDialog.tsx"
import { PlaygroundProvider } from "./playground/Playground.tsx"
import { useServer } from "./server/useServer.ts"
import { makeWagmiConfig } from "./wallet/config.ts"

AwakenButton.define()
AwakenPack.define()

const queryClient = new QueryClient()

const Frame = () => (
  <Tooltip.Provider delay={400}>
    <div className="isolate flex h-dvh flex-col">
      <Header>
        <CodeDialog />
      </Header>
      <div className="min-h-0 flex-1">
        <Outlet />
      </div>
    </div>
  </Tooltip.Provider>
)

/** Everything that needs a browser: 3D, custom elements and a wallet. The server only makes the document around it. */
export const App = () => {
  const { hasAlchemy } = useServer()
  const [wagmiConfig] = useState(() => makeWagmiConfig(hasAlchemy))

  return (
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={queryClient}>
        <PlaygroundProvider>
          <Frame />
        </PlaygroundProvider>
      </QueryClientProvider>
    </WagmiProvider>
  )
}
