// @vitest-environment jsdom
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PANEL_ID, closePanel, openPanel } from '../../src/content/inject'
import { aggregate } from '../../src/shared/origin'
import { deepSearchHandler } from '../../src/content/deep-search-handler'
import type { DeepSearchEvent } from '../../src/shared/messages'
import type { SourceOutcome } from '../../src/shared/deep/source'

vi.mock('../../src/shared/deep/registry', () => ({
  SOURCES: [
    {
      id: 'ca',
      label: 'The same product on amazon.ca',
      origins: [],
      applies: () => true,
      search: async () => [],
    },
  ],
}))

const productKey = { marketplace: 'amazon.com' as const, asin: 'B000000000' }
const verdict = aggregate({ productKey, evidence: [], searchedDeep: false })

let emit: (event: DeepSearchEvent) => void

const panelText = () => document.getElementById(PANEL_ID)?.shadowRoot?.textContent ?? ''

/** Open the panel, start a search, and stream one source's outcome through the port. */
function finishWith(outcome: SourceOutcome): void {
  const { onSearchWider } = deepSearchHandler(productKey)!
  act(() => openPanel(document.getElementById('productTitle')!, verdict, { onSearchWider }))
  act(() => onSearchWider())
  act(() => emit({ type: 'started', sourceIds: ['ca'] }))
  act(() => emit({ type: 'outcome', outcome }))
  act(() => emit({ type: 'done', verdict, foundCount: 0 }))
}

beforeEach(() => {
  document.body.innerHTML = '<span id="productTitle">A product</span>'
  vi.stubGlobal('chrome', {
    runtime: {
      connect: () => ({
        postMessage: () => {},
        disconnect: () => {},
        onMessage: { addListener: (fn: typeof emit) => (emit = fn) },
        onDisconnect: { addListener: () => {} },
      }),
    },
  })
})

afterEach(() => {
  act(() => closePanel())
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
})

describe('what the panel says when a wider search ends', () => {
  it('lists a source that failed instead of counting it as checked', () => {
    finishWith({
      sourceId: 'ca',
      status: 'failed',
      reason: 'amazon.ca asked for a robot check; not retried',
    })
    expect(panelText()).toContain(
      'The same product on amazon.ca: amazon.ca asked for a robot check; not retried'
    )
    expect(panelText()).not.toContain('none stated an origin')
  })

  it('counts a source that answered without an origin as checked', () => {
    finishWith({ sourceId: 'ca', status: 'nothing' })
    expect(panelText()).toContain('Checked 1 source; none stated an origin')
    expect(panelText()).not.toContain('did not answer')
  })
})
