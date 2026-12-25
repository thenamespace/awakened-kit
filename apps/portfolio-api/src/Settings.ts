import * as Context from "effect/Context"
import type * as Redacted from "effect/Redacted"

/** What the Worker is deployed with. */
export class Settings extends Context.Service<Settings, {
  readonly alchemyKey: Redacted.Redacted
  /** `null` without one: everything works, with Alchemy's pictures. */
  readonly openSeaKey: Redacted.Redacted | null
  readonly ipfsGateway: string | undefined
}>()("portfolio-api/Settings") {}
