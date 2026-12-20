// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { amazonStoreSource, isSameProduct } from '../../../../src/shared/deep/sources/amazon-store'
import { parseAmazonPage } from '../../../../src/shared/deep/sources/parse-amazon-page'
import type { FetchedPage } from '../../../../src/shared/deep/sources/amazon-store'
import type { ProductSeed } from '../../../../src/shared/deep/source'

const FIXTURES = import.meta.glob('../../../fixtures/amazon.ca/*.html', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>

const fixture = (asin: string) =>
  Object.entries(FIXTURES).find(([path]) => path.endsWith(`${asin}.html`))![1]

/** China, stated as "Country Of Origin". A model number, no GTIN. */
const KASA = 'B07B8W2KHZ'
/** Canada, stated as "Country of Origin". A GTIN, no model number. */
const MAPLE = 'B0C7D7W73T'
const URL = `https://www.amazon.ca/dp/${KASA}`
const MAPLE_URL = `https://www.amazon.ca/dp/${MAPLE}`
const AT = new Date('2026-12-19T12:00:00Z')

const parse = async (html: string, url: string) =>
  parseAmazonPage(new DOMParser().parseFromString(html, 'text/html'), url)

/** What the .ca page itself says, so seeds can match or miss it on purpose. */
const kasa = () => parse(fixture(KASA), URL)
const maple = () => parse(fixture(MAPLE), MAPLE_URL)

function source(page: FetchedPage, fetched: string[] = []) {
  return amazonStoreSource('amazon.ca', ['amazon.com'], {
    fetchPage: async (url) => {
      fetched.push(url)
      return page
    },
    parsePage: parse,
    now: () => AT,
  })
}

const seed = (over: Partial<ProductSeed> = {}): ProductSeed => ({
  marketplace: 'amazon.com',
  asin: KASA,
  ...over,
})
const signal = new AbortController().signal

describe('the amazon.ca source', () => {
  it('applies to amazon.com pages only', () => {
    const s = source({ status: 200, html: '' })
    expect(s.applies(seed())).toBe(true)
    expect(s.applies(seed({ marketplace: 'amazon.ca' }))).toBe(false)
    expect(s.applies(seed({ marketplace: 'amazon.co.uk' }))).toBe(false)
  })

  it('reads the same ASIN on amazon.ca when the GTIN matches', async () => {
    const page = await maple()
    expect(page.gtin).not.toBeNull()
    const fetched: string[] = []
    const evidence = await source({ status: 200, html: fixture(MAPLE) }, fetched).search(
      seed({ asin: MAPLE, gtin: page.gtin! }),
      signal
    )
    expect(fetched).toEqual([MAPLE_URL])
    expect(evidence).toHaveLength(1)
    expect(evidence[0]).toMatchObject({
      kind: 'manufactured',
      country: { code: 'CA' },
      sourceId: 'amazon-ca',
      sourceLabel: 'amazon.ca: Country of Origin',
      url: MAPLE_URL,
      confidence: 'medium',
      retrievedAt: AT.toISOString(),
    })
  })

  it('uses nothing when the GTINs differ', async () => {
    const evidence = await source({ status: 200, html: fixture(MAPLE) }).search(
      seed({ asin: MAPLE, gtin: '00000000000000' }),
      signal
    )
    expect(evidence).toEqual([])
  })

  it('falls back to the model number when the seed has no GTIN', async () => {
    const page = await kasa()
    expect(page.model).not.toBeNull()
    const s = source({ status: 200, html: fixture(KASA) })
    const [evidence] = await s.search(seed({ model: page.model!.toLowerCase() }), signal)
    expect(evidence).toMatchObject({ country: { code: 'CN' }, url: URL })
    expect(await s.search(seed({ model: 'NOT-THE-MODEL' }), signal)).toEqual([])
  })

  it('uses nothing when there is nothing to compare', async () => {
    expect(await source({ status: 200, html: fixture(KASA) }).search(seed(), signal)).toEqual([])
  })

  it('reports nothing for an ASIN amazon.ca does not list', async () => {
    expect(await source({ status: 404, html: '' }).search(seed({ gtin: '1' }), signal)).toEqual([])
    const notAProduct = '<html><body><p>Sorry, we could not find that page.</p></body></html>'
    expect(
      await source({ status: 200, html: notAProduct }).search(seed({ gtin: '1' }), signal)
    ).toEqual([])
  })

  it('stops at a robot check and says so, without retrying', async () => {
    const robot =
      '<html><body><form action="/errors/validateCaptcha"><p>Enter the characters you see below</p></form></body></html>'
    const fetched: string[] = []
    await expect(
      source({ status: 200, html: robot }, fetched).search(seed({ gtin: '1' }), signal)
    ).rejects.toThrow(/robot check/)
    expect(fetched).toHaveLength(1)
  })

  it('fails on a server error rather than reporting nothing', async () => {
    await expect(
      source({ status: 503, html: '' }).search(seed({ gtin: '1' }), signal)
    ).rejects.toThrow(/503/)
  })

  it('steps each field down one confidence level', async () => {
    // "Country of Publication" is already low, and stays low.
    const furhab = 'B09ZP3WS5G'
    const html = fixture(furhab)
    const page = await parse(html, `https://www.amazon.ca/dp/${furhab}`)
    const s = source({ status: 200, html })
    const match = page.gtin ? { gtin: page.gtin } : { model: page.model ?? 'none' }
    const evidence = await s.search(seed({ asin: furhab, ...match }), signal)
    for (const e of evidence) expect(e.confidence).toBe('low')
  })
})

describe('isSameProduct', () => {
  const page = { robotCheck: false, isProduct: true, fields: [] }
  it('prefers the GTIN over the model', () => {
    expect(isSameProduct(seed({ gtin: 'A', model: 'M' }), { ...page, gtin: 'B', model: 'M' })).toBe(
      false
    )
  })
  it('ignores case, spaces and hyphens in model numbers', () => {
    expect(
      isSameProduct(seed({ model: 'hs-103 p2' }), { ...page, gtin: null, model: 'HS103P2' })
    ).toBe(true)
  })
})
