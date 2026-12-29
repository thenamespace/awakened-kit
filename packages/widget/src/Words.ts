/**
 * Every text of the widget, for another tone or another language.
 *
 * **Details**
 *
 * `{nft}` is the NFT's name, `{collection}` its collection and `{name}` the name it is given.
 *
 * @stability unstable
 * @since 0.1.0
 */

/**
 * The English texts.
 *
 * **Example** (Changing some of them)
 *
 * ```ts import.meta.vitest
 * import { Words } from "@awakened-fun/widget"
 *
 * const german = { ...Words.english, awaken: "Aufwecken", done: "Fertig" }
 *
 * german.close // => "Close"
 * ```
 *
 * @stability unstable
 * @category constants
 * @since 0.1.0
 */
export const english = {
  // The button
  open: "Wake up your NFT",
  openNft: "Wake up",
  openUnnamed: "Give it a name",
  // Connecting
  connectTitle: "Which of yours is asleep?",
  connectText: "Connect your wallet to see the NFTs you can wake.",
  connect: "Connect wallet",
  connecting: "Connecting…",
  connectFailed: "Your wallet didn't connect. Try again.",
  // Choosing
  chooseTitle: "Who wakes up?",
  search: "Search your NFTs",
  noMatch: "Nothing here is called that.",
  loading: "Looking for your NFTs",
  listFailedTitle: "Your NFTs didn't load",
  listFailedText: "Check your connection and try again.",
  retry: "Try again",
  noneTitle: "Nothing to wake here",
  noneText: "This wallet holds none of the NFTs this site can wake.",
  switchWallet: "Use another wallet",
  awakeMark: "Awake",
  unrevealedMark: "Not revealed yet",
  back: "Choose another",
  // The pack
  sealedTitle: "Pull the tab to open",
  sealedText: "{nft} is asleep inside.",
  // The egg, before each of its taps
  crackTitle: "Tap to crack it open",
  crackAgain: "Again",
  crackLast: "One more",
  // The block of ice
  rubTitle: "Rub the frost off",
  asleepTitle: "{nft} is asleep",
  /** Before it is woken. Its agent's file is made from what it shows now. */
  unrevealed: "It isn't revealed yet. Its agent keeps this picture until you change it.",
  awaken: "Awaken",
  confirm: "Confirm in your wallet",
  confirmNext: "One more to confirm",
  owners: "Waiting for the other owners",
  sent: "Waking {nft}…",
  sentText: "It takes a few seconds.",
  cancel: "Cancel",
  cancelled: "Wallet closed, nothing spent",
  failed: "That didn't work. Try again.",
  notHolder: "This wallet doesn't hold it",
  noFunds: "Not enough ETH in this wallet",
  slow: "Still on its way. Try again soon.",
  // What it says
  hello: "Hi.",
  ask: "What's my name?",
  again: "Hi again.",
  thanks: "{name}. I like it.",
  /** Without a name to ask for, it ends with this. */
  awake: "I'm awake.",
  // The name
  namePlaceholder: "Name me",
  nameHint: "Write it on the card.",
  /** On a touch screen, where a tap brings up the keyboard. */
  nameTap: "Tap the card and write it.",
  /** The same for the egg. */
  shellHint: "Write it on the shell.",
  shellTap: "Tap the shell and write it.",
  /** And for the ice. */
  frostHint: "Write it in the frost.",
  frostTap: "Tap the frost and write it.",
  nameLabel: "Name",
  nameIt: "Name it {name}",
  nameTaken: "{name} is taken. Try another.",
  nameRefused: "{name} can't be used. Try another.",
  // The end
  done: "Done",
  another: "Wake another",
  flip: "Turn the card over",
  shellFlip: "Turn the shell around",
  iceFlip: "Turn the ice around",
  copied: "Copied",
  // The menu to share it
  share: "Share",
  shareX: "Post on X",
  /** Before it is pressed. X takes no picture from a link. */
  shareHint: "The picture is copied for you to paste",
  sharePaste: "Picture copied. Paste it into your post.",
  shareAttach: "Save the picture and add it to your post.",
  shareCopy: "Picture",
  shareSave: "Save",
  shareSaved: "Saved",
  shareLink: "Link",
  shareMore: "More",
  shareFailed: "The picture couldn't be made here.",
  // Small controls
  close: "Close",
  soundOn: "Turn sound on",
  soundOff: "Turn sound off",
  tear: "Tear open {nft}",
  crack: "Crack open {nft}",
  rub: "Rub the frost off {nft}",
  waking: "Waking up.",
  noGraphicsTitle: "This browser can't show it",
  noGraphicsText: "Update it, turn on hardware acceleration, or try another browser.",
  // The back of the card, the shell or the ice
  factName: "Name",
  factAgent: "Agent",
  factWallet: "Wallet",
  factNft: "Token",
  factNone: "None yet"
}

/**
 * The texts a site can change.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Words = Readonly<typeof english>
