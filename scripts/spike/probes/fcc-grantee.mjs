/**
 * FCC grantee registrations, from the FCC's open-data portal.
 *
 * What the plan hoped for was the equipment grant itself: FCC ID, product, and often a
 * factory address. Those records live on apps.fcc.gov, which answers a script with an
 * edge "Access Denied" (HTTP 403, robots.txt included). That is a control meant to stop
 * clients like this one, so it is recorded as a result, not worked around.
 *
 * What is open is the grantee register (dataset 3b3k-34jp): every company that has
 * registered to file for FCC authorisation, with its registered address. So this probe
 * answers a narrower question, "which country is the company that files for this
 * product's radio approval registered in?". That is the filer's office, not the factory:
 * it is `brand-origin` evidence at best, and is scored that way. The register's last
 * entry is dated 2021-03-22, so newer companies are missing from it.
 */
import { resolveCountry } from '../../../src/shared/origin/index.ts'
import { getJson } from '../http.mjs'
import { nameCore, namesMatch, seedNames } from '../names.mjs'

const DATASET = 'https://opendata.fcc.gov/resource/3b3k-34jp.json'

export const fccGrantee = {
  id: 'fcc-grantee',
  label: 'FCC grantee register (opendata.fcc.gov)',
  kind: 'brand-origin',
  applies: (seed) => seedNames(seed, ['manufacturer', 'brand']).length > 0,

  async search(seed) {
    for (const name of seedNames(seed, ['manufacturer', 'brand'])) {
      const core = nameCore(name)
      if (core.length < 3) continue
      const params = new URLSearchParams({
        // `core` is A-Z, 0-9 and spaces only, so it cannot break out of the literal. Its
        // spaces become wildcards: the register writes "TP-Link", the core is "TP LINK".
        $where: `upper(grantee_name) like '%${core.replaceAll(' ', '%')}%'`,
        $select: 'grantee_code,grantee_name,country',
        $limit: '50',
      })
      const response = await getJson(`${DATASET}?${params}`)
      if (!response.ok)
        return { status: 'failed', reason: `HTTP ${response.status} ${response.reason}` }

      const grantees = response.body.filter((row) => namesMatch(name, row.grantee_name))
      if (grantees.length === 0) continue

      const countries = [...new Set(grantees.map((g) => resolveCountry(g.country)?.code ?? '??'))]
      const shown = grantees
        .slice(0, 4)
        .map((g) => `${g.grantee_name} [${g.grantee_code}, ${g.country}]`)
      if (grantees.length > 4) shown.push(`and ${grantees.length - 4} more`)
      const detail = `${name} → ${shown.join('; ')}`
      return countries.length === 1 && countries[0] !== '??'
        ? { status: 'stated', country: countries[0], detail }
        : { status: 'found', reason: `grantees disagree: ${countries.join(', ')}`, detail }
    }
    return { status: 'not-found' }
  },
}
