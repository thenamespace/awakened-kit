/**
 * JSON in the one form RFC 8785 allows, so that everybody gets the same hash: sorted names and no spaces. `JSON.stringify`
 * writes numbers and text as the RFC does, and `sort` compares names by their UTF-16 units, as the RFC asks.
 *
 * @internal
 */
export const canonicalJson = (value: unknown): string => {
  if (typeof value !== "object" || value === null) return JSON.stringify(value)
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`

  const fields = Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1))

  return `{${fields.map(([name, field]) => `${JSON.stringify(name)}:${canonicalJson(field)}`).join(",")}}`
}
