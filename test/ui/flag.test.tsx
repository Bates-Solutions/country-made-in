// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it } from 'vitest'
import { Flag } from '../../src/panel/Flag'
import type { Alpha2 } from '../../src/shared/origin'

const render = async (code: Alpha2) => {
  const host = document.createElement('div')
  document.body.append(host)
  await act(async () => {
    createRoot(host).render(<Flag code={code} />)
  })
  // The SVG arrives from a lazy chunk; let it land.
  await act(async () => new Promise((r) => setTimeout(r, 50)))
  return host
}

afterEach(() => {
  document.body.innerHTML = ''
})

describe('Flag', () => {
  it('draws the bundled SVG, not the emoji Windows shows as letters', async () => {
    const host = await render('CN')
    const box = host.querySelector('[data-flag="CN"]')
    expect(box).not.toBeNull()
    expect(box!.querySelector('svg')).not.toBeNull()
    expect(host.textContent!.trim()).toBe('')
  })

  it('is hidden from screen readers, which already hear the country name', async () => {
    const host = await render('DE')
    expect(host.querySelector('[data-flag="DE"]')!.getAttribute('aria-hidden')).toBe('true')
  })

  it('draws nothing for a code with no flag', async () => {
    const host = await render('ZZ' as Alpha2)
    expect(host.innerHTML).toBe('')
  })
})
