import { getAddress, isAddress } from "viem"

import type { Config } from "../../Config.ts"
import * as NftSource from "../../NftSource.ts"

/** A page of the NFTs an account holds, as the site's config asks for them. `null` for what is no address. @internal */
export const findNfts = async (
  { chains, client, collections, filter, includeSpam, source }: Config,
  owner: string,
  cursor: string | undefined
): Promise<NftSource.list.Page | null> =>
  isAddress(owner)
    ? NftSource.list(client, { owner: getAddress(owner), chains, collections, cursor, filter, includeSpam, source })
    : null
