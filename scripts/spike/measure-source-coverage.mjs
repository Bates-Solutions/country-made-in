/**
 * Story 05-01's gate: measure a candidate source before writing an adapter for it.
 *
 *   node scripts/spike/measure-source-coverage.mjs [--offline]
 *
 * Throwaway, outside the extension, never shipped. For each fixture product it reads
 * the identifiers the extension itself would send (brand, manufacturer, model, GTIN,
 * via the real identity extractor) and asks each wired-in candidate source:
 *
 *   found    — did the source have this product's company at all
 *   stated   — did it state a country
 *   agrees   — on products whose page states an origin, did the source's country match
 *
 * `agrees` is scored against the page's stated origin in each `.expected.json`. Those
 * answers are drafts until checked by hand, and a company's country is not the
 * product's: both caveats belong next to any number quoted from here.
 *
 * Responses are cached in scripts/spike/.cache/ (gitignored); `--offline` refuses the
 * network and uses only the cache. Results go in SOURCE-COVERAGE.md, including the
 * sources that fail, so the decision is not re-litigated later.
 */
import './ts-resolve.mjs'
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { JSDOM } from 'jsdom'

const { extractIdentity } = await import('../../src/content/adapters/identity.ts')
const { fccGrantee } = await import('./probes/fcc-grantee.mjs')
const { wikidata } = await import('./probes/wikidata.mjs')

const FIXTURES = resolve(import.meta.dirname, '../../test/fixtures')
const MINIMUM = 30

/** Candidate sources from plan 05-04, in the plan's order. `probe: null` = not wired. */
const CANDIDATES = [
  {
    id: 'fcc-id',
    label: 'FCC ID grants (apps.fcc.gov)',
    probe: null,
    note: 'refuses scripts: HTTP 403 at the edge',
  },
  { id: 'fcc-grantee', label: fccGrantee.label, probe: fccGrantee },
  { id: 'retailer-gtin', label: 'Other retailers, keyed on GTIN', probe: null },
  { id: 'brand-site', label: "Brand's own site / spec sheets", probe: null },
  { id: 'wikidata', label: wikidata.label, probe: wikidata },
  { id: 'fda-establishment', label: 'FDA establishment registration', probe: null },
  { id: 'gs1-prefix', label: 'GS1 barcode prefix', probe: null },
]

function corpus() {
  if (!existsSync(FIXTURES)) return []
  const products = []
  for (const marketplace of readdirSync(FIXTURES)) {
    const dir = join(FIXTURES, marketplace)
    // .gitkeep and friends live alongside the marketplace directories.
    if (!statSync(dir).isDirectory()) continue
    for (const file of readdirSync(dir)) {
      if (!file.endsWith('.expected.json')) continue
      const asin = file.replace('.expected.json', '')
      const expected = JSON.parse(readFileSync(join(dir, file), 'utf8'))
      const html = readFileSync(join(dir, `${asin}.html`), 'utf8')
      const { document } = new JSDOM(html).window
      const identity = extractIdentity(document, `https://www.${marketplace}/dp/${asin}`)
      products.push({ marketplace, asin, expected, seed: { marketplace, ...identity } })
    }
  }
  return products
}

if (process.argv.includes('--offline')) {
  globalThis.fetch = async () => {
    throw new Error('offline: response not in cache')
  }
}

const products = corpus()
console.log(
  `Corpus: ${products.length} product(s) across ${new Set(products.map((p) => p.marketplace)).size} marketplace(s)`
)
if (products.length < MINIMUM) {
  console.log(`\nGate NOT runnable: ${products.length} products, ${MINIMUM} is the minimum for`)
  console.log('a hit rate to mean anything. Capture more with scripts/capture-fixture.js,')
  console.log('then scripts/scrub-fixture.mjs.')
  process.exit(0)
}

const pageCountry = (p) => p.expected.expect?.claims?.manufactured?.country ?? null

const summary = []
for (const candidate of CANDIDATES) {
  if (!candidate.probe) {
    summary.push({ candidate })
    continue
  }
  console.log(`\n## ${candidate.id}`)
  const tally = { applies: 0, found: 0, stated: 0, scorable: 0, agrees: 0, failed: 0 }
  const byMarketplace = {}
  for (const p of products) {
    const m = (byMarketplace[p.marketplace] ??= { n: 0, stated: 0 })
    m.n++
    if (!candidate.probe.applies(p.seed)) {
      console.log(`  ${p.marketplace}/${p.asin}  skipped (no brand or manufacturer)`)
      continue
    }
    tally.applies++
    const result = await candidate.probe.search(p.seed)
    if (result.status === 'failed') tally.failed++
    if (result.status === 'stated' || result.status === 'found') tally.found++
    let verdict = ''
    if (result.status === 'stated') {
      tally.stated++
      m.stated++
      const truth = pageCountry(p)
      if (truth) {
        tally.scorable++
        if (truth === result.country) tally.agrees++
        verdict = truth === result.country ? `agrees with page (${truth})` : `page says ${truth}`
      }
    }
    const what = result.status === 'stated' ? result.country : result.status
    console.log(
      `  ${p.marketplace}/${p.asin}  ${what.padEnd(9)} ${verdict.padEnd(22)} ${result.detail ?? result.reason ?? ''}`
    )
  }
  summary.push({ candidate, tally, byMarketplace })
}

console.log('\n## Summary\n')
console.log('| Source | Applies | Found | Stated | Agrees with page | Failed |')
console.log('| ------ | ------: | ----: | -----: | ---------------: | -----: |')
for (const { candidate, tally } of summary) {
  if (!tally) {
    console.log(`| ${candidate.id} | — | — | — | — | ${candidate.note ?? 'no probe'} |`)
    continue
  }
  console.log(
    `| ${candidate.id} | ${tally.applies}/${products.length} | ${tally.found} | ${tally.stated} | ${tally.agrees}/${tally.scorable} | ${tally.failed} |`
  )
}
for (const { candidate, byMarketplace } of summary) {
  if (!byMarketplace) continue
  const parts = Object.entries(byMarketplace).map(([m, v]) => `${m} ${v.stated}/${v.n}`)
  console.log(`\n${candidate.id} stated, by marketplace: ${parts.join(', ')}`)
}
