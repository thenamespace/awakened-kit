import { createFileRoute } from "@tanstack/react-router"

import { findWithAlchemy } from "../../server/alchemy.ts"

export const Route = createFileRoute("/api/alchemy/$network/getNFTsForOwner")({
  server: { handlers: { GET: ({ params, request }) => findWithAlchemy(request, params.network) } }
})
