import { describe, expect, it } from 'vitest'
import { uiStyles, withPropertyFallbacks } from '../../src/content/ui-host'

describe('withPropertyFallbacks', () => {
  it('restates each @property initial value in the base layer', () => {
    const css =
      '@property --tw-border-style{syntax:"*";inherits:false;initial-value:solid}' +
      '@property --tw-shadow { syntax: "*"; inherits: false; initial-value: 0 0 #0000 }'
    const out = withPropertyFallbacks(css)
    expect(out.startsWith(css)).toBe(true)
    expect(out).toContain(
      '@layer base{*,::before,::after,::backdrop{--tw-border-style:solid;--tw-shadow:0 0 #0000}}'
    )
  })

  it('skips properties with no initial value', () => {
    const out = withPropertyFallbacks('@property --tw-shadow-color{syntax:"*";inherits:false}')
    expect(out).not.toContain('@layer base')
  })

  it('is applied to the compiled stylesheet the shadow roots adopt', () => {
    // The real Tailwind output, so a Tailwind upgrade that changes how it emits
    // @property, or a ui-host that adopts the raw sheet, fails here.
    expect(uiStyles).toMatch(/@property --tw-border-style/)
    const fallback = /@layer base\{\*,::before,::after,::backdrop\{([^}]*)\}\}/.exec(uiStyles)
    expect(fallback?.[1]).toContain('--tw-border-style:solid')
    expect(fallback?.[1]).toMatch(/--tw-shadow:0 0 #0000/)
  })
})
