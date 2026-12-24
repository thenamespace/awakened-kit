import type { AwakenButton, AwakenPack, OwnedNft } from "@awakened-fun/widget"
import type { DetailedHTMLProps, HTMLAttributes } from "react"

type Tag<E, Own> = DetailedHTMLProps<HTMLAttributes<E>, E> & Own

type ButtonProperties = Partial<
  Pick<
    AwakenButton.AwakenButton,
    "account" | "actions" | "appearance" | "config" | "display" | "nft" | "nfts"
  >
>

declare module "react" {
  namespace JSX {
    interface IntrinsicElements {
      "awakened-button": Tag<
        AwakenButton.AwakenButton,
        ButtonProperties & {
          readonly onstep?: (
            event: CustomEvent<{ readonly step: AwakenButton.Step; readonly nft: OwnedNft.OwnedNft | null }>
          ) => void
          readonly onawake?: (event: CustomEvent<{ readonly nft: OwnedNft.OwnedNft }>) => void
        }
      >
      "awakened-pack": Tag<AwakenPack.AwakenPack, Partial<Pick<AwakenPack.AwakenPack, "appearance" | "nft">>>
    }
  }
}
