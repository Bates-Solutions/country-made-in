import type { ParsedAmazonPage } from './sources/parse-amazon-page'

/** Message type the offscreen document answers. */
export const OFFSCREEN_PARSE = 'country-made-in:parse-amazon-page'

const PATH = 'src/offscreen/index.html'

let creating: Promise<void> | null = null

/** Create the offscreen document once; concurrent callers share the same creation. */
async function ensureDocument(): Promise<void> {
  const url = chrome.runtime.getURL(PATH)
  const existing = await chrome.runtime.getContexts({
    contextTypes: [chrome.runtime.ContextType.OFFSCREEN_DOCUMENT],
    documentUrls: [url],
  })
  if (existing.length > 0) return
  creating ??= chrome.offscreen
    .createDocument({
      url: PATH,
      reasons: [chrome.offscreen.Reason.DOM_PARSER],
      justification: "Read the origin fields on another Amazon store's product page.",
    })
    .finally(() => {
      creating = null
    })
  await creating
}

/** Parse a fetched page in the offscreen document. Service worker only. */
export async function parseInOffscreen(html: string, url: string): Promise<ParsedAmazonPage> {
  await ensureDocument()
  const result = (await chrome.runtime.sendMessage({ type: OFFSCREEN_PARSE, html, url })) as
    ParsedAmazonPage | undefined
  if (!result) throw new Error('the page reader did not answer')
  return result
}
