import { describe, expect, it } from 'vitest'
import manifest from '../../../src/manifest.json'
import { SOURCES } from '../../../src/shared/deep/registry'
import { requiredOrigins } from '../../../src/shared/deep/orchestrator'

const SEED = { marketplace: 'amazon.com', asin: 'B000000000' } as const

/** Chrome's match-pattern test, enough for the patterns this manifest uses. */
function covers(pattern: string, origin: string): boolean {
  const re = new RegExp(
    '^' +
      pattern
        .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
        .replace('*://', 'https?://')
        .replace('://\\*\\.', '://(?:[^/]+\\.)?')
        .replace(/\*/g, '.*') +
      '$'
  )
  return re.test(origin.replace(/\*$/, ''))
}

describe('the source registry', () => {
  // Plan 05-01 is a gate: a source is registered only after its hit rate is measured
  // against the corpus and recorded in SOURCE-COVERAGE.md. Naming the list here makes
  // adding one a deliberate act.
  it('holds only the sources that passed the 05-01 coverage gate', () => {
    expect(SOURCES.map((s) => s.id)).toEqual(['amazon-ca'])
  })

  it('gives every registered source a unique id', () => {
    expect(new Set(SOURCES.map((s) => s.id)).size).toBe(SOURCES.length)
  })

  it('declares at least one origin for every registered source', () => {
    for (const source of SOURCES) expect(source.origins.length).toBeGreaterThan(0)
  })

  it('needs no origin the manifest does not declare', () => {
    const m = manifest as { host_permissions: string[]; optional_host_permissions?: string[] }
    const declared = [...m.host_permissions, ...(m.optional_host_permissions ?? [])]
    for (const origin of requiredOrigins(SOURCES, SEED)) {
      expect(
        declared.some((p) => covers(p, origin)),
        origin
      ).toBe(true)
    }
  })

  it('keeps the manifest free of optional host permissions while nothing needs them', () => {
    // amazon.ca is already a host permission, so the wider search asks for nothing new.
    // A source that needs a new origin adds it to optional_host_permissions, and this
    // expectation changes with it.
    expect(
      (manifest as { optional_host_permissions?: string[] }).optional_host_permissions
    ).toBeUndefined()
  })
})
