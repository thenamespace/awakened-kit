import type { Config } from "../../Config.ts"
import type { Naming } from "../../Feature.ts"

/** Who gives names on this site, if anybody does. @internal */
export const namingOf = ({ features = [] }: Config): Naming | undefined =>
  features.find(({ naming }) => naming !== undefined)?.naming
