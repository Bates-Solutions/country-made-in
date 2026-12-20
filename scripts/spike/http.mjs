/**
 * The one way the spike's probes reach the network: cached on disk, one request a
 * second per host, and an honest User-Agent.
 *
 * The cache means a re-run measures the same responses instead of hitting the source
 * again, and lets the numbers in SOURCE-COVERAGE.md be reproduced offline. Delete
 * scripts/spike/.cache/ to measure afresh.
 *
 * The User-Agent says what this is and where it lives, as Wikimedia's policy asks. It
 * never claims to be a browser: a source that refuses a script gets recorded as
 * refusing it, not worked around.
 */
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const CACHE = resolve(import.meta.dirname, '.cache')
const USER_AGENT =
  'country-made-in-coverage-spike/0.1 (+https://github.com/Bates-Solutions/country-made-in)'
const GAP_MS = 1000

const lastRequest = new Map()

const sleep = (ms) => new Promise((done) => setTimeout(done, ms))

async function throttle(host) {
  const wait = (lastRequest.get(host) ?? 0) + GAP_MS - Date.now()
  if (wait > 0) await sleep(wait)
  lastRequest.set(host, Date.now())
}

/**
 * GET a JSON document. Resolves `{ ok: true, body }` or `{ ok: false, status, reason }`;
 * never throws, so one bad answer is a data point rather than the end of the run.
 * Only successful responses are cached: a refusal today should be asked again tomorrow.
 */
export async function getJson(url) {
  const key = createHash('sha256').update(url).digest('hex').slice(0, 32)
  const file = join(CACHE, `${key}.json`)
  if (existsSync(file)) return { ok: true, body: JSON.parse(readFileSync(file, 'utf8')) }

  await throttle(new URL(url).host)
  try {
    const response = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
      signal: AbortSignal.timeout(20_000),
    })
    if (!response.ok) return { ok: false, status: response.status, reason: response.statusText }
    const body = await response.json()
    mkdirSync(CACHE, { recursive: true })
    writeFileSync(file, JSON.stringify(body))
    return { ok: true, body }
  } catch (error) {
    return { ok: false, status: 0, reason: String(error?.message ?? error) }
  }
}
