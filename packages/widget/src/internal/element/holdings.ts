/** The NFTs of whoever is connected, a page at a time, and which of them are awake already. */
import { getAddress, isAddress } from "viem"

import type { Actions, Awakened } from "../../Actions.ts"
import type { Config } from "../../Config.ts"
import * as NftSource from "../../NftSource.ts"
import type { OwnedNft } from "../../OwnedNft.ts"
import { wait } from "../stage/timeline.ts"

/** A single NFT is not shown before it is known whether it is awake, but for no longer than this, in seconds. */
const patience = 2.5
/** A page that could not be read is asked for again after this long, in seconds, while its place in the list can be seen. */
const pause = 4

/** @internal */
export interface Needs {
  readonly config: () => Config | null
  readonly account: () => string | null | undefined
  /** The NFTs the site names itself. */
  readonly given: () => ReadonlyArray<OwnedNft> | undefined
  readonly status: () => Actions["status"]
  readonly learn: (nft: OwnedNft, awakened: Awakened) => void
  readonly tell: (error: unknown) => void
  readonly changed: () => void
}

/** @internal */
export class Holdings {
  /** What was found so far. `undefined` before the first page. */
  nfts: ReadonlyArray<OwnedNft> | undefined
  /** Where the next page is, and `null` when there is none. */
  next: string | null = null
  /** How often a later page could not be read. */
  misses = 0
  /** The first page could not be read. */
  hasFailed = false
  private readonly needs: Needs
  private loading: Promise<void> | null = null
  private isAsking = false
  /** Goes up when somebody else is connected, so what was still loading is dropped. */
  private run = 0

  constructor(needs: Needs) {
    this.needs = needs
  }

  /** Forgets everything: the site or the visitor changed. */
  clear(): void {
    this.run += 1
    this.nfts = undefined
    this.hasFailed = false
    this.next = null
    this.loading = null
    this.isAsking = false
  }

  /** Finds the first of them, once. */
  load(): Promise<void> {
    this.loading ??= this.start()

    return this.loading
  }

  /** Asks again after it failed. */
  async retry(): Promise<void> {
    this.clear()
    this.needs.changed()
    await this.load()
  }

  /** Goes on with the next page. */
  async more(): Promise<void> {
    if (this.next === null || this.isAsking) return
    await this.read(this.next)
  }

  private async start(): Promise<void> {
    const given = this.needs.given()

    return given === undefined ? this.read(undefined) : this.check(given)
  }

  private async read(cursor: string | undefined): Promise<void> {
    const config = this.needs.config()
    const owner = this.needs.account()
    if (config === null || owner === null || owner === undefined || !isAddress(owner)) {
      // Asked again once somebody is connected.
      this.loading = null
      return
    }
    const { run } = this
    this.isAsking = true
    try {
      const { chains, client, collections, filter, includeSpam, source } = config
      const page = await NftSource.list(client, {
        owner: getAddress(owner),
        chains,
        collections,
        cursor,
        filter,
        includeSpam,
        source
      })
      if (run !== this.run) return
      for (const { error } of page.failures) this.needs.tell(error)
      const isOnly = cursor === undefined && page.items.length === 1 && page.cursor === null
      const checked = this.check(page.items)
      if (isOnly) await checked
      if (run !== this.run) return
      this.nfts = [...this.nfts ?? [], ...page.items]
      this.next = page.cursor
    } catch (error) {
      if (run !== this.run) return
      this.needs.tell(error)
      if (cursor === undefined) this.hasFailed = true
      else {
        // What is there already stays.
        await wait(pause)
        if (run !== this.run) return
        this.misses += 1
      }
    }
    this.isAsking = false
    this.needs.changed()
  }

  /** Finds out which of them are awake. One that cannot be checked is shown asleep, and waking it checks again. */
  private async check(nfts: ReadonlyArray<OwnedNft>): Promise<void> {
    const status = this.needs.status()
    if (status === undefined || nfts.length === 0) return
    const answers = status(nfts, { account: this.needs.account() ?? null }).then((all) => {
      all.forEach((awakened, i) => {
        const nft = nfts[i]
        if (awakened !== null && nft !== undefined) this.needs.learn(nft, awakened)
      })
      if (all.some((awakened) => awakened !== null)) this.needs.changed()
    }, (error: unknown) => this.needs.tell(error))
    await Promise.race([answers, wait(patience)])
  }
}
