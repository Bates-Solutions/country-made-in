// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it } from 'vitest'
import { Flag, hasFlag } from '../../src/panel/Flag'
import { COUNTRIES } from '../../src/shared/origin'
import type { Alpha2 } from '../../src/shared/origin'

const settle = () => act(async () => new Promise((r) => setTimeout(r, 50)))

const render = async (code: Alpha2) => {
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  await act(async () => {
    root.render(<Flag code={code} />)
  })
  // The SVG arrives from a lazy chunk; let it land.
  await settle()
  return { host, root }
}

afterEach(() => {
  document.body.innerHTML = ''
})

describe('Flag', () => {
  it('draws the bundled SVG, not the emoji Windows shows as letters', async () => {
    const { host } = await render('CN')
    const box = host.querySelector('[data-flag="CN"]')
    expect(box).not.toBeNull()
    expect(box!.querySelector('svg')).not.toBeNull()
    expect(host.textContent!.trim()).toBe('')
  })

  it('is hidden from screen readers, which already hear the country name', async () => {
    const { host } = await render('DE')
    expect(host.querySelector('[data-flag="DE"]')!.getAttribute('aria-hidden')).toBe('true')
  })

  it('draws nothing for a code with no flag', async () => {
    const { host } = await render('ZZ' as Alpha2)
    expect(host.innerHTML).toBe('')
  })

  it('never draws the previous country under a new code', async () => {
    const { host, root } = await render('CN')
    expect(host.querySelector('#flag-icons-cn, [id^="flag-icons-cn"]')).not.toBeNull()

    act(() => root.render(<Flag code="DE" />))
    // Before the DE chunk lands: an empty DE box, not China's flag inside it.
    expect(host.querySelector('[data-flag="DE"]')).not.toBeNull()
    expect(host.querySelector('[id^="flag-icons-cn"]')).toBeNull()

    await settle()
    expect(host.querySelector('[data-flag="DE"] svg')).not.toBeNull()
  })

  it('has a flag for every country in the table', () => {
    expect(COUNTRIES.filter((c) => !hasFlag(c.code)).map((c) => c.code)).toEqual([])
  })
})
