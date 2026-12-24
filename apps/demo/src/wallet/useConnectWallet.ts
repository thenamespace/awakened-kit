import { useCallback } from "react"
import { useConnect, useConnectors } from "wagmi"

/** Connects the first wallet that this browser has. It fails when somebody says no, or has none. */
export const useConnectWallet = (): () => Promise<void> => {
  const connectors = useConnectors()
  const { mutateAsync } = useConnect()

  return useCallback(async () => {
    // Wallets that announce themselves come after the plain one, and know their own name.
    const connector = connectors.at(-1)
    if (connector === undefined) throw new Error("This browser has no wallet.")
    await mutateAsync({ connector })
  }, [connectors, mutateAsync])
}
