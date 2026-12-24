import { getRouteApi } from "@tanstack/react-router"

/** What this page's server has keys for. */
export const useServer = () => getRouteApi("__root__").useLoaderData()
