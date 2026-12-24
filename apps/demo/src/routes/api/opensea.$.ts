import { createFileRoute } from "@tanstack/react-router"

import { askOpenSea } from "../../server/openSea.ts"

export const Route = createFileRoute("/api/opensea/$")({
  server: { handlers: { GET: ({ params, request }) => askOpenSea(request, params._splat ?? "") } }
})
