/**
 * Failures in indexer reads: an indexer that cannot serve the query, cannot be reached, is behind, or answers with
 * something the SDK cannot read. The same classes and guards as the Promise API.
 *
 * @stability unstable
 * @since 0.1.0
 */
export * from "../IndexerError.ts"
