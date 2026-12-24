import { createServerFn } from "@tanstack/react-start"

import { keys } from "./keys.ts"
import { origin } from "./origin.ts"

/** What the page has to know about its server. It learns that there is a key, never the key. */
export const describeServer = createServerFn({ method: "GET" }).handler(() => {
  const { alchemy, openSea } = keys()

  return { origin: origin(), hasAlchemy: alchemy !== "", hasOpenSea: openSea !== "" }
})
