import type { Hex } from "viem"

const ethereumAndBase = "0x0000007b02230091a7ed01230072f7006a004d60a8d4e71d599b8104250f0000"

/**
 * The conduit OpenSea moves NFTs through on each chain it serves. Only OpenSea can change who uses one.
 *
 * @internal
 */
export const openSeaConduits: Readonly<Record<number, Hex>> = {
  1: ethereumAndBase,
  8453: ethereumAndBase,
  4663: "0x61159fefdfada89302ed55f8b9e89e2d67d8258712b3a3f89aa88525877f1d5e"
}
