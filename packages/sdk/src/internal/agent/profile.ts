import type * as AgentFile from "../../AgentFile.ts"
import type * as Awakened from "../../Awakened.ts"
import type * as Indexer from "../../Indexer.ts"
import { toHttpsUrl } from "../http/load.ts"

/**
 * The profile with a picture an app can show: over HTTPS, or in the URL itself. Any other one is left out.
 *
 * @internal
 */
export const withPicture = (
  profile: Indexer.Profile,
  gateways: Awakened.Awakened.Config["gateways"]
): Indexer.Profile => {
  const image = profile.image?.trim() ?? ""

  return { ...profile, image: /^data:image\//iu.test(image) ? image : toHttpsUrl(image, gateways) ?? null }
}

/** @internal */
export const profileOf = (
  { description, image, name }: AgentFile.AgentFile,
  gateways: Awakened.Awakened.Config["gateways"]
): Indexer.Profile =>
  withPicture({ name: name ?? null, description: description ?? null, image: image ?? null }, gateways)
