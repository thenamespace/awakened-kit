import { createFileRoute } from "@tanstack/react-router"

import { readChain } from "../../server/alchemy.ts"

export const Route = createFileRoute("/api/rpc/$network")({
  server: { handlers: { POST: ({ params, request }) => readChain(request, params.network) } }
})
