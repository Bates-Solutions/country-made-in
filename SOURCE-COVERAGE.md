# Source coverage

Which sources the wider search may use, and the evidence for including or excluding each.

Plan 05-01 makes this a gate: **an adapter is written only after its hit rate has been
measured against the fixture corpus and recorded here.** The point is to avoid building
adapters on intuition, and to stop a rejected source being re-proposed later because
nobody wrote down why it lost.

> This lives at the repo root rather than in `docs/`, which is gitignored in full (see
> `.gitignore`). A record whose purpose is to stop a decision being re-litigated is no use
> on one machine.

## Status: one candidate passes for amazon.com: the same product on amazon.ca

The corpus is **31 products** across five marketplaces (amazon.com, .ca, .co.uk, .de,
.fr). Two candidates have probes wired in, FCC and Wikidata (measured 2026-12-19, see
[Results](#results-2026-12-19)). **Neither says where a product was made.** The same
product's page on amazon.ca does, for 8 of the 15 amazon.com products: see
[the cross-store measurement](#the-same-product-on-amazons-other-stores-the-best-lead-for-amazoncom).
Its adapter is the only one written (`src/shared/deep/sources/amazon-store.ts`). In a live
browser it found an origin for [8 of 20 products](#live-check-2026-12-30).

```
$ node scripts/spike/measure-source-coverage.mjs            # live, caches responses
$ node scripts/spike/measure-source-coverage.mjs --offline  # cache only
```

What the corpus already shows about Amazon itself:

| | Products | States an origin the extractor reads |
| --- | --- | --- |
| amazon.com | 15 | 0 (one shows "Region of Origin: USA" on Italian coffee) |
| amazon.ca | 6 | 4 |
| amazon.co.uk | 5 | 3 (plus "Region of Origin: Yorkshire" on tea) |
| amazon.de | 3 | 2 |
| amazon.fr | 2 | 2 |

So the deep search matters most on amazon.com, which is also where `correct` cannot be
scored: a product with no stated origin has no ground truth. The gate has to report
`found` and `stated` for those separately from `correct` on the 11 that do state one.

`src/shared/deep/registry.ts` therefore holds only amazon.ca, and a test names the list so
that adding a source is deliberate. Everything around it (permissions, orchestration,
streaming, merging) is built and tested, so another adapter that passes the gate is a small
addition rather than a new subsystem.

## What gets measured

For each product and each candidate source:

| Column | Meaning |
| ------ | ------- |
| `found` | The source had this product at all |
| `stated` | It stated an origin |
| `correct` | That origin matched the human-verified ground truth in the fixture's `.expected.json` |

`correct` is the number that matters. A source with high `stated` and low `correct` is
worse than no source, because it manufactures confidence — which is the failure this
whole project exists to correct.

## Results (2026-12-19)

Seeds are what the extension itself would send: brand, manufacturer and model from the
page, read by the real identity extractor (`src/content/adapters/identity.ts`). 27 of 31
products have a model number as well as a brand or manufacturer; all 31 have a name.
"Agrees with page" is scored only on products whose page states an origin, against
drafted answers not yet checked by hand.

| Source | Found | Stated a country | Agrees with page | Claim kind it can support |
| ------ | ----: | ---------------: | ---------------: | ------------------------- |
| FCC ID grants (apps.fcc.gov) | — | — | — | Not measurable: refuses scripts |
| FCC grantee register | 11/31 | 7/31 | 1/2 | `brand-origin` at most |
| Wikidata | 15/31 | 12/31 | 2/5 | `brand-origin` |

On amazon.com, where the page never states an origin, FCC stated 4 of 15 and Wikidata 5
of 15. None of those can be scored, and all are a company's country, not a factory's.

### FCC: fails the gate

- **The grant records are closed to us.** FCC IDs, products and factory addresses live
  on apps.fcc.gov, which returns an edge "Access Denied" (HTTP 403) to a script,
  `robots.txt` included. That is a control aimed at clients like this one, so it is
  respected, not worked around. The unofficial JSON endpoint other tools wrap
  (`apps.fcc.gov/OETLabServices`) returns the same 403.
- **What is open answers a different question.** The FCC's open-data grantee register
  (opendata.fcc.gov, dataset `3b3k-34jp`, 50,153 companies) gives each filing company's
  registered country: the filer's office, not the factory. Its newest entry is dated
  2021-03-22.
- **Name matching picks the wrong company.** With only a name to go on, "Lodge" (cast
  iron) matched Lodge Electronics and "Brooks" (running shoes) matched Brooks
  Automation: 3 of the 7 stated answers are a different company. Big brands file under
  several entities in different countries (Mattel: US and Hong Kong; TP-Link: Hong Kong
  and China), which the probe reports as a conflict rather than a country.
- Verdict: **rejected.** Reconsider only if the FCC opens the grant records to scripts,
  and then key on the FCC ID printed on the product, not the brand name.

### Wikidata: passes only as a labelled brand-origin line

- Every entity it matched was the right company: matching requires the name to be the
  entity's label or alias exactly, and the entity to look like a company or brand. The
  cost is recall: "Lodge" (labelled "Lodge Cast Iron"), "Anker" ("Anker Innovations") and
  "Brooks" ("Brooks Running") were missed.
- What it states is where the brand is based, including a parent's country where the
  brand has none of its own (Amazon Basics → Amazon, US). That differs from where the
  product was made in 3 of the 5 scorable cases: Russell Hobbs (GB, made in CN), Amazon
  Basics (US, made in CN), Oral-B (US via Procter & Gamble, made in DE).
- Verdict: **does not fill the amazon.com gap.** It could support a separate, clearly
  labelled "brand based in" line, never the "made in" badge. Whether that line is worth
  having is a product decision, not a coverage one.
- Free, keyless, and its policy asks only for a descriptive User-Agent, which the spike
  sends.

### Amazon's own manufacturer and importer addresses: no help on amazon.com

Measured 2026-12-19. Not a third-party source, so no probe: the question was whether the
page already carries a usable address when its origin field is empty. Two places hold one:

- **Detail-table rows** ("Manufacturer contact information", importer, packer), which the
  identity extractor already collects as `addressHints`. Present on 9 of 31 corpus pages.
- **The EU product-safety (GPSR) side sheet**, "Safety images and contacts" →
  "Manufacturer information" and "Responsible person". It is outside the sections the
  capture script keeps, and its contents load only when a tab is clicked, so it is not
  in the corpus. Checked live, signed out, on all 31 pages: present on the 5 .de and .fr
  pages, absent on every .com, .ca and .co.uk page.

| | amazon.com | .ca | .co.uk | .de | .fr |
| --- | ---: | ---: | ---: | ---: | ---: |
| Pages with a manufacturer contact block | 1 of 15 (empty) | 5 of 6 (2 hold no address) | 2 of 5 | 3 of 3 | 2 of 2 |
| Address names a country in words | 0 | 2 | 1 (two countries) | 1 | 0 |

Of the 8 pages with both a contact block and a stated origin, 2 hold no address; the other 6:

- **Right when the seller is the factory.** All three Chinese no-name sellers on .de and .fr
  list a manufacturer in China and the page says China. But the country is never written
  out: the field is blank and the address is pinyin ("Shenzhenshi …", "Nanshanqu"), so the
  extension's resolver finds nothing in any of the five side-sheet addresses. Reading them
  needs city and province names, which is a gazetteer, not an alias table.
- **Wrong when the brand is Western.** Russell Hobbs lists offices in Germany and the UK
  for a kettle made in China; Kasa (TP-Link) lists a Canadian office for a plug made in
  China. Oral-B's German address matches its German manufacture, but that is the brand's
  office happening to be in the country of manufacture.
- **Responsible persons are per seller, not per product.** JBL's side sheet lists ten sellers' entries,
  including companies unrelated to JBL. They say who answers for the listing in the EU,
  nothing about origin.

Verdict: **does not fill the amazon.com gap** (one empty address in 15). On EU pages a
manufacturer address in China is a fair hint of Chinese manufacture for unbranded goods,
and it is already on the page; using it would mean opening the side sheet (or its data
request) and recognising Chinese place names. Worth revisiting for the EU marketplaces,
not for the US one.

### The same product on Amazon's other stores: the best lead for amazon.com

Measured 2026-12-19: each of the 15 amazon.com products opened under the same ASIN on
amazon.ca, .co.uk, .de and .fr (signed out, visible browser, no robot check), and run
through the extension's own extractor. A hit counts only where the other store's page is
the same product: the GTIN matches, or the model number where a page has no GTIN. Every
listing found passed that check, including one .de page carrying another seller's title
on the same DeWalt barcode.

| | Products (of 15) |
| --- | ---: |
| Listed on at least one other store | 11 |
| Another store states an origin | 8 |
| ...with a "Country of Origin" row | 5 |
| ...only via "Country of Publication" (low confidence, see `labels.ts`) | 3 |
| Stores disagree | 2 |

- **amazon.ca does nearly all the work.** 8 of 8 hits are on .ca; the EU stores add an
  origin for only 2 products, and for one of those they contradict .ca.
- **Disagreements are real.** Mega Bloks: Canada on .ca, Mexico on .co.uk, .de and .fr.
  Owala: China on .ca (Country of Publication), USA on the three EU stores (Country of
  Origin). The aggregator's `disputed` state exists for this; it must not pick one.
- **No-name goods were not the easy wins.** Of the three Chinese no-name sellers in the
  .com sample, two are on no other store and one is on all four with no origin on any.
  The hits are mostly established brands (Lavazza, DeWalt, Craftsman, Amazon Basics,
  Anker, Lodge, Owala, Mega Bloks), whose catalogue entries are shared across stores.
- Verdict: **passes as a `manufactured` source for amazon.com, starting with .ca only.**
  8 of 15 is the first number in this file that moves the US store. Each lookup is one
  extra page request to amazon.ca from the user's browser, same-product checked by GTIN
  or model before any field is used, and the evidence must say which store it came from.
  The host permission it needs is `https://www.amazon.ca/*`, nothing wider. Still open: how
  hard to cache (by GTIN, across stores).

#### Live check (2026-12-30)

The finished adapter, run from the extension's service worker in a real browser on 20
amazon.com products outside the corpus, picked by hand while browsing. Counted from the
lookup log of a debug build (`npm run build:debug`), one result per product.

| Result | Products (of 20) |
| --- | ---: |
| amazon.ca states an origin | 8 |
| ...with a "Country of Origin" row | 5 |
| ...only via "Country of Publication" (low confidence) | 3 |
| Same product, no origin stated | 9 |
| Not listed on amazon.ca under that ASIN (404) | 2 |
| Rejected by the same-product check | 1 |
| Robot check, or any other failure | 0 |

- **The live rate is 8 of 20 (40%), against 8 of 15 (53%) in the corpus.** Both samples are
  small, so the gap may be chance. On "Country of Origin" rows alone it is 5 of 20 against
  5 of 15.
- **A background fetch works.** All 20 lookups got a product page or a plain 404.
- **The usual miss is amazon.ca stating no origin,** which no change to this adapter can fix.
  A further source is what would raise the rate.
- **The one rejection was our bug.** The model numbers were equal except for an invisible
  formatting character on the .ca page. The comparison now ignores those. That page states
  no origin, so the fix does not change the 8.
- These answers were not checked against a package or label, so this measures `stated`, not
  `correct`.

## Candidates

From plan 05-04, ordered by how close each gets to actual manufacture.

| Source | Yields | Claim kind | Status |
| ------ | ------ | ---------- | ------ |
| FCC ID database | Grantee, often the manufacturing address | `manufactured` | Rejected 2026-12-19: grants refuse scripts; the open grantee register gives the filer's country, and name matching found the wrong company 3 of 7 times |
| Same ASIN on other Amazon stores | Their stated origin, same product checked by GTIN or model | `manufactured` | Built, amazon.ca only. 2026-12-19: 8 of 15 corpus products, 2 disputed. Live 2026-12-30: 8 of 20 |
| Other retailers (B&H, Walmart, Target, Home Depot) | Their own stated origin, keyed on GTIN | `manufactured` | Not measured — see note |
| Brand's own site / spec sheets | Stated origin | `manufactured` / `brand-origin` | Not measured |
| Wikidata | Brand → parent company → HQ country | `brand-origin` | Measured 2026-12-19: 12/31 stated, brand-origin only; no adapter until a "brand based in" line is wanted |
| FDA establishment registration | Registered manufacturing sites | `manufactured` | Not measured |
| GS1 barcode prefix | Country that **registered the barcode** | `brand-origin` at most | Not measured |
| Customs / bills of lading | Actual shipments and their export country | `shipped-from` | Deferred to plan 06 — commercial, key-gated |

### On fetching from other retailers

**Decision (2026-09-06): in scope.** An endpoint that serves a request is fair to
request from; securing it is the operator's business, not ours. What we must not do is
work around a control that is there to stop us — no evading bot detection, no
impersonating a browser we are not, no ignoring a `robots.txt` we have been served.

Two things to be accurate about when these are measured:

- **These are mostly not APIs.** Walmart's is partner-gated behind an approved key, and
  Home Depot and B&H publish none; the closest to a public interface is the
  unauthenticated JSON endpoint behind Target's own product pages. In practice this
  candidate means parsing product HTML, which is more fragile than an API and needs
  re-checking at gate time rather than assumed from this note.
- **Requests come from the user's IP.** A retailer that objects does not reply with a
  refusal, it blocks the address — and the person locked out of Home Depot is the user,
  not us. That is the real cost, and it is a reason to keep request volume low and to
  cache hard, not a reason to skip the candidate.

The gate settles this on evidence rather than argument: a source that gets blocked has a
poor hit rate and fails 05-01 on the numbers.

### On GS1 prefixes

Include only if labelled honestly. A barcode prefix identifies the GS1 member
organisation the **brand owner** registered with — not where anything was made. "690 =
made in China" is a widely repeated myth, and repeating it would be exactly the class of
confident wrong answer this project exists to avoid.

## Host permissions

The manifest declares **no** `optional_host_permissions`. With an empty source registry
there are no origins to ask for, and the minimal declaration for zero origins is none —
carrying `https://*/*` in the meantime would have every intermediate build tell a Chrome
Web Store reviewer the extension "may request access to all websites", with no answer to
why. A test asserts the manifest stays clean while the registry is empty.

When a source passes the gate, add exactly the origins it needs, and nothing wider.

### Where the permission grant happens

`chrome.permissions.request()` needs two things at once: the API, and a user gesture.

| Context | Has the API | Has a gesture |
| ------- | ----------- | ------------- |
| Content script | **No** — only `chrome.dom`, `chrome.i18n`, `chrome.storage` and part of `chrome.runtime` | Yes |
| Service worker | Yes | **No** |
| Options page / popup | Yes | Yes |

So the grant is made from the **options page**, which is what plan 05-02 meant by
"offer 'always allow deep search' in options". The button in the panel cannot prompt; the
service worker checks whether the origins are already held and replies `needs-permission`
if not, and the panel points the user at settings.

## Growing the corpus

```bash
# In the browser console on an Amazon product page:
#   paste scripts/capture-fixture.js
node --experimental-strip-types scripts/scrub-fixture.mjs <captured.html>
```

Then write the sibling `.expected.json` from what a human reads off the rendered page —
never from what a parser produced, or the corpus stops being ground truth.
