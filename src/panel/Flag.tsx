import { useEffect, useState } from 'react'
import type { Alpha2 } from '../shared/origin'

/**
 * Each flag is its own lazy chunk, so a page loads the one SVG it shows rather than all
 * 270-odd. Emoji flags would cost nothing, but Windows draws them as the two letters of
 * the code ("CN"), which is no flag at all for most desktop users.
 */
const FLAGS = import.meta.glob<string>('/node_modules/flag-icons/flags/4x3/*.svg', {
  query: '?raw',
  import: 'default',
})

const loaderFor = (code: Alpha2) =>
  FLAGS[`/node_modules/flag-icons/flags/4x3/${code.toLowerCase()}.svg`]

/**
 * A country's flag, drawn inline.
 *
 * Inline markup rather than an `<img>`: an image URL injected into Amazon's page answers
 * to Amazon's Content-Security-Policy, and a bundled SVG string does not. The box is
 * sized before the SVG arrives so the label beside it does not jump.
 */
export function Flag({ code, className = '' }: { code: Alpha2; className?: string }) {
  const [svg, setSvg] = useState<string | null>(null)

  useEffect(() => {
    const load = loaderFor(code)
    if (!load) return
    let live = true
    void load().then((markup) => live && setSvg(markup))
    return () => {
      live = false
    }
  }, [code])

  if (!loaderFor(code)) return null

  return (
    <span
      aria-hidden="true"
      data-flag={code}
      className={`inline-block aspect-[4/3] h-[1em] shrink-0 overflow-hidden rounded-[2px] align-[-0.125em] shadow-[0_0_0_1px_rgb(0_0_0/0.15)] [&>svg]:block [&>svg]:h-full [&>svg]:w-full ${className}`}
      dangerouslySetInnerHTML={svg ? { __html: svg } : undefined}
    />
  )
}
