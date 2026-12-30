import { SOURCES } from '../shared/deep/registry'
import { describeOrigins } from '../shared/deep/permissions'
import { startDeepSearch } from './deep-search'
import { summarize } from '../shared/deep/outcomes'
import { updatePanel } from './inject'
import type { DeepSearchHandle } from './deep-search'
import type { ProductSeed, SourceOutcome } from '../shared/deep/source'

/**
 * Wire the wider search to the panel.
 *
 * Returns `null` when no registered source applies to this page (amazon.ca, for one, is
 * searched only from amazon.com) — there is nothing to search, and a button
 * offering a search that cannot happen is worse than no button. It would promise a
 * permission prompt that never appears and answer "checked 0 sources", which reads as a
 * search that found nothing rather than one that never ran.
 */
export function deepSearchHandler(
  seed: ProductSeed
): { onSearchWider: () => void; cancel: () => void } | null {
  if (!SOURCES.some((source) => source.applies(seed))) return null

  let handle: DeepSearchHandle | null = null
  let outcomes: SourceOutcome[] = []
  let total = 0
  const labelOf = (id: string) => SOURCES.find((source) => source.id === id)?.label ?? id

  const cancel = () => {
    handle?.cancel()
    handle = null
  }

  return {
    cancel,
    onSearchWider: () => {
      cancel()
      outcomes = []
      total = 0
      updatePanel({ phase: 'searching', total: 0, done: 0 })

      handle = startDeepSearch(seed, (event) => {
        switch (event.type) {
          case 'needs-permission':
            updatePanel({ phase: 'needs-permission', hosts: describeOrigins(event.origins) })
            break
          case 'started':
            total = event.sourceIds.length
            updatePanel({ phase: 'searching', total, done: 0 })
            break
          case 'outcome':
            outcomes.push(event.outcome)
            updatePanel({ phase: 'searching', total, done: outcomes.length })
            break
          case 'done': {
            // Counted from what this search found, not from the merged verdict — the
            // page may already have supplied a claim, and that is not a deep-tier hit.
            // A failed or timed-out source is listed as unanswered, not counted as checked.
            const { answered, unanswered } = summarize(outcomes, labelOf)
            updatePanel(
              { phase: 'finished', checked: answered, found: event.foundCount, unanswered },
              event.verdict
            )
            break
          }
          case 'error':
            updatePanel({ phase: 'error', reason: event.reason })
            break
        }
      })
    },
  }
}
