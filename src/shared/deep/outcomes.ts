import type { SourceOutcome } from './source'

/** A source that was asked but gave no answer, as the panel shows it. */
export interface Unanswered {
  label: string
  reason: string
}

/** What one wider search amounted to, for the panel. */
export interface SearchSummary {
  /** Sources that answered, with an origin or without one. */
  answered: number
  /** Sources that failed or timed out. Not an answer, so not counted as checked. */
  unanswered: Unanswered[]
}

const failedOrTimedOut = (outcome: SourceOutcome) =>
  outcome.status === 'failed' || outcome.status === 'timeout'

/**
 * Split a search's outcomes into answers and non-answers.
 *
 * A failed or timed-out source is not "checked": counting it that way told the user a
 * source had nothing to say when it never answered (amazon.ca serving a robot check, for
 * one). Skipped sources were never asked, so they are in neither list.
 */
export function summarize(
  outcomes: readonly SourceOutcome[],
  labelOf: (sourceId: string) => string
): SearchSummary {
  const answered = outcomes.filter((o) => o.status === 'found' || o.status === 'nothing').length
  const unanswered = outcomes.flatMap((outcome): Unanswered[] => {
    if (outcome.status === 'failed')
      return [{ label: labelOf(outcome.sourceId), reason: outcome.reason }]
    if (outcome.status === 'timeout')
      return [{ label: labelOf(outcome.sourceId), reason: 'took too long to answer' }]
    return []
  })
  return { answered, unanswered }
}

/**
 * Whether every source asked gave an answer. Only then does the verdict record a wider
 * search: one where a source failed has not searched what it claims to have searched.
 */
export const everySourceAnswered = (outcomes: readonly SourceOutcome[]) =>
  !outcomes.some(failedOrTimedOut)
