import { describe, expect, it } from 'vitest'
import { everySourceAnswered, summarize } from '../../../src/shared/deep/outcomes'
import type { SourceOutcome } from '../../../src/shared/deep/source'

const labelOf = (id: string) => `label:${id}`

describe('summarize', () => {
  it('counts found and nothing as answers', () => {
    const outcomes: SourceOutcome[] = [
      { sourceId: 'a', status: 'found', evidence: [] },
      { sourceId: 'b', status: 'nothing' },
    ]
    expect(summarize(outcomes, labelOf)).toEqual({ answered: 2, unanswered: [] })
  })

  it('lists a failed or timed-out source as unanswered, not checked', () => {
    const outcomes: SourceOutcome[] = [
      {
        sourceId: 'ca',
        status: 'failed',
        reason: 'amazon.ca asked for a robot check; not retried',
      },
      { sourceId: 'fcc', status: 'timeout' },
      { sourceId: 'b', status: 'nothing' },
    ]
    expect(summarize(outcomes, labelOf)).toEqual({
      answered: 1,
      unanswered: [
        { label: 'label:ca', reason: 'amazon.ca asked for a robot check; not retried' },
        { label: 'label:fcc', reason: 'took too long to answer' },
      ],
    })
  })

  it('leaves a skipped source out of both', () => {
    const outcomes: SourceOutcome[] = [
      { sourceId: 'a', status: 'skipped', reason: 'not applicable' },
    ]
    expect(summarize(outcomes, labelOf)).toEqual({ answered: 0, unanswered: [] })
  })
})

describe('everySourceAnswered', () => {
  it('is true when every source answered or was skipped', () => {
    expect(
      everySourceAnswered([
        { sourceId: 'a', status: 'nothing' },
        { sourceId: 'b', status: 'skipped', reason: 'not applicable' },
      ])
    ).toBe(true)
  })

  it('is false when a source failed', () => {
    expect(everySourceAnswered([{ sourceId: 'a', status: 'failed', reason: 'HTTP 503' }])).toBe(
      false
    )
  })

  it('is false when a source timed out', () => {
    expect(everySourceAnswered([{ sourceId: 'a', status: 'timeout' }])).toBe(false)
  })
})
