/**
 * Wikidata: the brand (or, failing that, the manufacturer named on the page), its
 * country, and its parent company.
 *
 * Everything here is `brand-origin` evidence: a company's country is where it is
 * registered or headquartered, never where a given product was made. A Lodge skillet
 * made in Tennessee agrees with Lodge's entry by coincidence of fact, not because the
 * source knows anything about the skillet.
 *
 * Name lookup uses the search API, then keeps only an entity whose label or alias is the
 * seed's name exactly (after the shared core reduction) and that looks like a company or
 * a brand. "Brooks" is a surname long before it is a shoe brand; an entity is accepted
 * only with a headquarters, an industry, a parent, or a company or brand type.
 */
import { getJson } from '../http.mjs'
import { nameCore, seedNames } from '../names.mjs'

const API = 'https://www.wikidata.org/w/api.php'

/** instance-of values that mark an entity as a company or a brand. */
const ORGANISATION_TYPES = new Set([
  'Q4830453', // business
  'Q783794', // company
  'Q6881511', // enterprise
  'Q891723', // public company
  'Q1589009', // privately held company
  'Q658255', // subsidiary
  'Q167037', // corporation
  'Q778575', // conglomerate
  'Q13235160', // manufacturer
  'Q431289', // brand
  'Q167270', // trademark
  'Q43229', // organization
])

/** Claim values worth reading, preferred rank first, deprecated ignored. */
function values(entity, property) {
  const claims = (entity?.claims?.[property] ?? []).filter((c) => c.rank !== 'deprecated')
  claims.sort((a, b) => (b.rank === 'preferred') - (a.rank === 'preferred'))
  return claims.map((c) => c.mainsnak?.datavalue?.value).filter(Boolean)
}

const ids = (entity, property) =>
  values(entity, property)
    .map((v) => v.id)
    .filter(Boolean)

async function entities(list) {
  if (list.length === 0) return {}
  const params = new URLSearchParams({
    action: 'wbgetentities',
    ids: list.join('|'),
    props: 'claims|labels',
    languages: 'en',
    format: 'json',
  })
  const response = await getJson(`${API}?${params}`)
  return response.ok ? (response.body.entities ?? {}) : null
}

function looksLikeOrganisation(entity) {
  return (
    ids(entity, 'P31').some((id) => ORGANISATION_TYPES.has(id)) ||
    ids(entity, 'P159').length > 0 ||
    ids(entity, 'P452').length > 0 ||
    ids(entity, 'P749').length > 0 ||
    ids(entity, 'P127').length > 0
  )
}

/** ISO alpha-2 of the entity's country: its own, else its headquarters', else its origin. */
async function countryOf(entity) {
  let country = ids(entity, 'P17')[0]
  if (!country) {
    const hq = ids(entity, 'P159')[0]
    if (hq) country = ids((await entities([hq]))?.[hq], 'P17')[0]
  }
  country ??= ids(entity, 'P495')[0]
  if (!country) return null
  const code = values((await entities([country]))?.[country], 'P297')[0]
  return typeof code === 'string' ? code.toUpperCase() : null
}

const label = (entity) => entity?.labels?.en?.value ?? entity?.id

export const wikidata = {
  id: 'wikidata',
  label: 'Wikidata brand → parent → country',
  kind: 'brand-origin',
  applies: (seed) => seedNames(seed, ['brand', 'manufacturer']).length > 0,

  async search(seed) {
    for (const name of seedNames(seed, ['brand', 'manufacturer'])) {
      const core = nameCore(name)
      if (core.length < 2) continue
      const params = new URLSearchParams({
        action: 'wbsearchentities',
        search: name,
        language: 'en',
        type: 'item',
        limit: '10',
        format: 'json',
      })
      const response = await getJson(`${API}?${params}`)
      if (!response.ok)
        return { status: 'failed', reason: `HTTP ${response.status} ${response.reason}` }

      const exact = response.body.search
        .filter((hit) => nameCore(hit.match?.text ?? hit.label ?? '') === core)
        .map((hit) => hit.id)
      const found = await entities(exact)
      if (found === null) return { status: 'failed', reason: 'wbgetentities failed' }

      const entity = exact.map((id) => found[id]).find(looksLikeOrganisation)
      if (!entity) continue

      const own = await countryOf(entity)
      const parentId = ids(entity, 'P749')[0] ?? ids(entity, 'P127')[0]
      let parent = ''
      let parentCountry = null
      if (parentId) {
        const parentEntity = (await entities([parentId]))?.[parentId]
        parentCountry = await countryOf(parentEntity)
        parent = `, parent ${label(parentEntity)} (${parentCountry ?? '?'})`
      }
      // A brand with no country of its own (Amazon Basics) takes its owner's, and says so.
      const country = own ?? parentCountry
      const via = own ? '' : country ? ', country via parent' : ''
      const detail = `${name} → ${label(entity)} [${entity.id}]${parent}${via}`
      return country
        ? { status: 'stated', country, detail }
        : { status: 'found', reason: 'no country on the entity', detail }
    }
    return { status: 'not-found' }
  },
}
