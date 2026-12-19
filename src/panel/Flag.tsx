import { useEffect, useState } from 'react'
import type { Alpha2 } from '../shared/origin'

/**
 * Each flag is its own lazy chunk, so a page loads the one SVG it shows rather than all
 * 250. Emoji flags would cost nothing, but Windows draws them as the two letters of the
 * code ("CN"), which is no flag at all for most desktop users.
 *
 * `??.svg`, not `*.svg`: flag-icons also ships sub-national and organisation flags
 * (`gb-nir`, `sh-ta`, `un`) that no alpha-2 code can reach, some of them 100 KB and up.
 */
const FLAGS = import.meta.glob<string>('/node_modules/flag-icons/flags/4x3/??.svg', {
  query: '?raw',
  import: 'default',
})

const loaderFor = (code: Alpha2) =>
  FLAGS[`/node_modules/flag-icons/flags/4x3/${code.toLowerCase()}.svg`]

/** Whether a flag is bundled for this code. */
export const hasFlag = (code: Alpha2): boolean => loaderFor(code) !== undefined

/**
 * A country's flag, drawn inline.
 *
 * Inline markup rather than an `<img>`: an image URL injected into Amazon's page answers
 * to Amazon's Content-Security-Policy, and a bundled SVG string does not. The box is
 * sized before the SVG arrives so the label beside it does not jump.
 */
export function Flag({ code, className = '' }: { code: Alpha2; className?: string }) {
  // Keyed by code: when the panel re-renders with a new verdict, the previous country's
  // flag must not stay drawn under the new code while the new chunk loads.
  const [loaded, setLoaded] = useState<{ code: Alpha2; svg: string } | null>(null)

  useEffect(() => {
    const load = loaderFor(code)
    if (!load) return
    let live = true
    load()
      .then((svg) => {
        if (live) setLoaded({ code, svg })
      })
      // A chunk can fail to load, e.g. after the extension reloads under an open tab.
      // The empty box is the right fallback, and Amazon's console is not ours to fill.
      .catch(() => {})
    return () => {
      live = false
    }
  }, [code])

  if (!hasFlag(code)) return null

  const svg = loaded?.code === code ? loaded.svg : null
  return (
    <span
      aria-hidden="true"
      data-flag={code}
      className={`inline-block aspect-[4/3] h-[1em] shrink-0 overflow-hidden rounded-[2px] align-[-0.125em] shadow-[0_0_0_1px_rgb(0_0_0/0.15)] [&>svg]:block [&>svg]:h-full [&>svg]:w-full ${className}`}
      dangerouslySetInnerHTML={svg ? { __html: svg } : undefined}
    />
  )
}
