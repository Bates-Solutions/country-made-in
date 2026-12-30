import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEEP_SEARCH_PORT } from '../../src/shared/messages'
import { OriginCache } from '../../src/shared/cache'
import { aggregate, countryByCode } from '../../src/shared/origin'
import type { DeepSearchEvent } from '../../src/shared/messages'
import type { Evidence } from '../../src/shared/origin'
import type { OriginSource } from '../../src/shared/deep/source'
import type { StorageArea } from '../../src/shared/cache'

const search = vi.hoisted(() => vi.fn<OriginSource['search']>())

vi.mock('../../src/shared/deep/registry', () => ({
  SOURCES: [{ id: 'ca', label: 'amazon.ca', origins: [], applies: () => true, search }],
}))

const productKey = { marketplace: 'amazon.com' as const, asin: 'B000000000' }

const pageEvidence: Evidence = {
  kind: 'manufactured',
  country: countryByCode('CN')!,
  sourceId: 'amazon-detail-table',
  sourceLabel: 'Country of Origin',
  url: 'https://www.amazon.com/dp/B000000000',
  quote: 'China',
  confidence: 'high',
  retrievedAt: '2026-09-05T00:00:00.000Z',
}

function memoryStorage(): StorageArea {
  let data: Record<string, unknown> = {}
  return {
    get: async () => structuredClone(data),
    set: async (items) => {
      data = { ...data, ...structuredClone(items) }
    },
  }
}

type Listener<T> = (value: T) => void

/** Import the worker against a stubbed `chrome` and return the listener it registered. */
async function loadWorker(storage: StorageArea): Promise<Listener<unknown>> {
  let onConnect: Listener<unknown> | undefined
  vi.stubGlobal('chrome', {
    runtime: { onConnect: { addListener: (fn: Listener<unknown>) => (onConnect = fn) } },
    storage: { local: storage },
  })
  vi.resetModules()
  await import('../../src/background/service-worker')
  return onConnect!
}

/** Run one search over a fake port and resolve with its `done` event. */
function runSearch(connect: Listener<unknown>) {
  return new Promise<Extract<DeepSearchEvent, { type: 'done' }>>((resolve, reject) => {
    let onMessage: Listener<unknown> | undefined
    connect({
      name: DEEP_SEARCH_PORT,
      postMessage: (event: DeepSearchEvent) => {
        if (event.type === 'done') resolve(event)
        if (event.type === 'error') reject(new Error(event.reason))
      },
      onMessage: { addListener: (fn: Listener<unknown>) => (onMessage = fn) },
      onDisconnect: { addListener: () => {} },
    })
    onMessage!({ type: 'start', seed: productKey })
  })
}

beforeEach(() => {
  vi.spyOn(console, 'info').mockImplementation(() => {})
})

afterEach(() => {
  search.mockReset()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('what a wider search stores', () => {
  it('does not record a wider search when a source failed, and keeps earlier evidence', async () => {
    const storage = memoryStorage()
    const cache = new OriginCache(storage)
    await cache.put(
      productKey,
      aggregate({ productKey, evidence: [pageEvidence], searchedDeep: false })
    )
    search.mockRejectedValue(new Error('amazon.ca asked for a robot check; not retried'))

    const done = await runSearch(await loadWorker(storage))
    const stored = await cache.get(productKey)

    for (const verdict of [done.verdict, stored]) {
      expect(verdict?.searchedDeep).toBe(false)
      expect(verdict?.evidence).toEqual([pageEvidence])
    }
  })

  it('records a wider search when every source answered', async () => {
    const storage = memoryStorage()
    search.mockResolvedValue([])

    const done = await runSearch(await loadWorker(storage))

    expect(done.verdict.searchedDeep).toBe(true)
    expect((await new OriginCache(storage).get(productKey))?.searchedDeep).toBe(true)
  })
})
