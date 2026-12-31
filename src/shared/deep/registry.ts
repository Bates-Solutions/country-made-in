import { parseInOffscreen } from './offscreen'
import { logLookup } from './lookup-trace'
import type { OriginSource } from './source'
import { amazonStoreSource, fetchSignedOut } from './sources/amazon-store'

/**
 * The sources the wider search will run.
 *
 * Plan 05's first story is a gate: a source is added here only after its hit rate is
 * measured against the fixture corpus and recorded in `SOURCE-COVERAGE.md`, so a
 * rejected source is not re-litigated later.
 *
 * - **amazon.ca** passed on 2026-12-19: the same ASIN on amazon.ca states an origin for
 *   8 of the 15 amazon.com corpus products, which state none themselves. Its origin is
 *   already in the manifest's `host_permissions`, so it asks for nothing new.
 *
 * FCC, Wikidata and the EU stores' address blocks were measured and rejected; see
 * `SOURCE-COVERAGE.md`.
 */
export const SOURCES: readonly OriginSource[] = [
  amazonStoreSource('amazon.ca', ['amazon.com'], {
    fetchPage: fetchSignedOut,
    parsePage: parseInOffscreen,
    // Replaced at build time, so an ordinary build contains no lookup logging at all.
    ...(import.meta.env.MODE === 'debug' ? { trace: logLookup } : {}),
  }),
]
