import { matchOriginLabel, normaliseLabel } from './labels'
import type { OriginSourceId } from '../../shared/sources'
import { rowCells, sectionOf, text } from './dom'
import type { ClaimKind, Confidence } from '../../shared/origin'

export type { OriginSourceId }

export interface OriginField {
  /** The label as the page shows it, without invisible bidi marks or a trailing colon. */
  label: string
  /** The value text, verbatim — handed to `resolveOrigin` untouched. */
  rawText: string
  /** Stable identity of the markup shape this came from. */
  sourceId: OriginSourceId
  /** Nearest identified region of the page. Context only — Amazon's id, so unstable. */
  sectionId: string | null
  kind: ClaimKind
  confidence: Confidence
}

/**
 * The label as the page shows it: same words and case, without the invisible bidi marks
 * and the trailing colon Amazon puts around detail-bullet labels. Left in, they make the
 * bullet copy of a field look different from the table copy of the same field.
 */
function shownLabel(label: string): string {
  return label
    .replace(/[\u200e\u200f\u202a-\u202e]/g, '')
    .replace(/\s*[:\uff1a]\s*$/, '')
    .trim()
}

/**
 * `<tr><th>Country of Origin</th><td>China</td></tr>`.
 *
 * The value is taken by DOM relationship — the row's own cell — not by string offset.
 * The prior art regexed raw HTML with a greedy lookbehind whose capture start depends on
 * surrounding markup, which is why it returns plausible-looking values read from an
 * arbitrary position.
 */
function fromTableRows(root: ParentNode): OriginField[] {
  const found: OriginField[] = []
  for (const row of root.querySelectorAll('tr')) {
    const cells = rowCells(row)
    if (!cells) continue

    const match = matchOriginLabel(text(cells.label))
    if (!match) continue

    // An empty cell is "not stated", not a claim. Amazon renders the label with a blank
    // value often enough that treating it as a finding would manufacture evidence.
    const rawText = text(cells.value)
    if (!rawText) continue

    found.push({
      label: shownLabel(text(cells.label)),
      rawText,
      sourceId: 'amazon-detail-table',
      sectionId: sectionOf(row),
      ...match,
    })
  }
  return found
}

/**
 * `<li><span class="a-text-bold">Country of Origin :</span><span>China</span></li>`.
 *
 * Amazon's detail bullets put the label in a bold span and the value in its sibling.
 * Where there is no sibling the label and value share one text node, so the text is
 * split on the first colon — and only then, never as a general fallback.
 */
function fromDetailBullets(root: ParentNode): OriginField[] {
  const found: OriginField[] = []
  for (const item of root.querySelectorAll('li')) {
    if (item.querySelector('li')) continue // outer list wrapper, not a row

    const bold = item.querySelector('.a-text-bold, b, strong, dt')
    if (bold) {
      const label = text(bold)
      const match = matchOriginLabel(label)
      if (match) {
        const sibling = bold.nextElementSibling
        // Cut where the label actually sits, not at its length. A bullet can open with a
        // marker span, and slicing by length then shifts into the value — enough of a
        // prefix and the country itself is truncated away.
        const whole = text(item)
        const at = whole.indexOf(label)
        const value = sibling
          ? text(sibling)
          : whole.slice(at === -1 ? label.length : at + label.length).replace(/^\s*[:：]?\s*/, '')
        if (value) {
          found.push({
            label: shownLabel(label),
            rawText: value,
            sourceId: 'amazon-detail-bullets',
            sectionId: sectionOf(item),
            ...match,
          })
        }
        continue
      }
    }

    const whole = text(item)
    const split = whole.indexOf(':')
    if (split === -1) continue
    const label = whole.slice(0, split)
    const match = matchOriginLabel(label)
    if (!match) continue
    const value = whole.slice(split + 1).trim()
    if (value) {
      found.push({
        label: shownLabel(label),
        rawText: value,
        sourceId: 'amazon-detail-bullets',
        sectionId: sectionOf(item),
        ...match,
      })
    }
  }
  return found
}

/** `<dt>Country of Origin</dt><dd>China</dd>`. */
function fromDefinitionLists(root: ParentNode): OriginField[] {
  const found: OriginField[] = []
  for (const term of root.querySelectorAll('dt')) {
    const match = matchOriginLabel(text(term))
    if (!match) continue
    const value = term.nextElementSibling
    if (value?.tagName.toLowerCase() !== 'dd') continue
    const rawText = text(value)
    if (rawText) {
      found.push({
        label: shownLabel(text(term)),
        rawText,
        sourceId: 'amazon-definition-list',
        sectionId: sectionOf(term),
        ...match,
      })
    }
  }
  return found
}

/**
 * Every origin field on the page.
 *
 * Extraction and interpretation stay separate: this returns the text the page shows and
 * nothing more. Deciding what country that text names is `resolveOrigin`'s job, and the
 * two are separately testable because of it.
 *
 * Returns an empty array when the page states no origin — which is the most common case,
 * and the one where a guess does the most damage.
 */
export function extractOriginFields(
  root: ParentNode,
  include: (sourceId: OriginSourceId) => boolean = () => true
): OriginField[] {
  // Sources the user switched off are dropped before deduping, not after. Otherwise the
  // copy a switched-off source won the dedupe with would take the surviving copy with it.
  const all = [
    ...fromTableRows(root),
    ...fromDetailBullets(root),
    ...fromDefinitionLists(root),
  ].filter((field) => include(field.sourceId))

  // The same field often appears in two sections of an Amazon page, written slightly
  // differently in each ("Country Of Origin" in the table, "Country of origin :" in the
  // bullets). Counting both would turn one statement into two agreeing sources.
  const seen = new Set<string>()
  return all.filter((field) => {
    const key = `${field.kind}|${normaliseLabel(field.label)}|${field.rawText.toLowerCase().trim()}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}
