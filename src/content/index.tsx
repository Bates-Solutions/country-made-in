import { OriginCache } from '../shared/cache'
import { SOURCES } from '../shared/deep/registry'
import { badgeState } from './badge-state'
import { extractIdentity } from './adapters/identity'
import { describeOrigins } from '../shared/deep/permissions'
import { findTitleAnchor, mountBadge } from './inject'
import { isActiveOn, loadSettings } from '../shared/settings'
import { marketplaceFromHostname } from '../shared/marketplaces'
import { observeListing } from './adapters/listing'
import { productAsin, runPassiveTier } from './passive'
import { requiredOrigins } from '../shared/deep/orchestrator'
import { deepSearchHandler } from './deep-search-handler'
import { seedFrom } from './deep-search'
import type { Settings } from '../shared/settings'

const TAG = '[country-made-in]'

async function runOnProductPage(settings: Settings): Promise<void> {
  const result = await runPassiveTier(
    document,
    location.href,
    location.hostname,
    new OriginCache(),
    () => new Date(),
    settings
  )
  if (!result) return

  const anchor = findTitleAnchor()
  if (!anchor) {
    console.warn(`${TAG} product title not found; no badge shown`)
    return
  }

  const identity = extractIdentity(document, location.href)
  const seed = seedFrom(result.productKey, identity)
  const deep = deepSearchHandler(seed)

  mountBadge(anchor, badgeState(result.verdict), result.verdict, {
    ...(deep ? { onSearchWider: deep.onSearchWider } : {}),
    searchHosts: describeOrigins(requiredOrigins(SOURCES, seed)),
    // Closing the panel must stop the search, or it runs on with nothing to report to.
    ...(deep ? { onPanelClose: deep.cancel } : {}),
  })
}

async function start(): Promise<void> {
  const marketplace = marketplaceFromHostname(location.hostname)
  const settings = await loadSettings()

  // Checked before anything reads the page: "off" must mean nothing is read, not that
  // the reading happens and the badge is withheld.
  if (!isActiveOn(settings, marketplace)) return

  if (productAsin(location.href)) {
    await runOnProductPage(settings)
    return
  }

  if (settings.listingBadges === 'off') return

  // Tiles carry no origin data, so there is nothing to badge until a source passes the
  // 05-01 coverage gate. Observing now keeps the teardown path exercised.
  const stop = observeListing(document, () => {})
  addEventListener('pagehide', stop, { once: true })
}

void start().catch((error: unknown) => console.warn(`${TAG} failed to start`, error))
