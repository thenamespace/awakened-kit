/** Sends what this page asks for on to a provider with the server's own key, so no key is ever in the page. */

export const refuse = (status: number, why: string) => Response.json({ error: why }, { status })

/** Another site, or an address typed in the browser. A script can pretend, so the host still has to limit how much one visitor asks. */
const isOwnPage = (request: Request) => request.headers.get("sec-fetch-site") === "same-origin"

export const forward = async (
  request: Request,
  { body, headers, key, url }: {
    readonly url: string
    readonly key: string
    readonly headers: Readonly<Record<string, string>>
    readonly body?: string | undefined
  }
): Promise<Response> => {
  if (!isOwnPage(request)) return refuse(403, "Only this site's own pages can ask.")
  if (key === "") return refuse(501, "This server has no key for it.")
  // What the visitor's browser says about itself stays here.
  const answer = await fetch(url, {
    method: request.method,
    headers: {
      accept: "application/json",
      ...body !== undefined && { "content-type": "application/json" },
      ...headers
    },
    signal: request.signal,
    ...body !== undefined && { body }
  }).catch(() => null)
  if (answer === null) return refuse(502, "The provider did not answer.")
  const kept = ["content-type", "retry-after"].flatMap((name) => {
    const value = answer.headers.get(name)

    return value === null ? [] : [[name, value] as const]
  })

  return new Response(answer.body, { status: answer.status, headers: Object.fromEntries(kept) })
}
