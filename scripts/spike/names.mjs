/**
 * Company-name matching shared by the probes.
 *
 * Seeds carry names as Amazon printed them ("Spectrum Brands UK Ltd", "TP-Link",
 * "SHENZHEN OFSPOWER ELECTRONIC TECHNOLOGY CO.,LTD."), and registries carry their own
 * forms. Both are reduced to a core: upper case, punctuation to spaces, legal suffixes
 * dropped. A match is then the seed's core appearing as whole words at the start of the
 * registry's core, so "Anker" matches "Anker Innovations Limited" but not "Guangzhou
 * Hanker Electronic", and "Lodge" does not match "Hunting Lodge Supplies".
 */
const SUFFIXES = new Set([
  'INC',
  'INCORPORATED',
  'LTD',
  'LIMITED',
  'LLC',
  'LLP',
  'CO',
  'COMPANY',
  'CORP',
  'CORPORATION',
  'GMBH',
  'AG',
  'SA',
  'SAS',
  'SRL',
  'SPA',
  'BV',
  'NV',
  'PLC',
  'PTY',
  'KG',
  'UK',
  'USA',
  'US',
])

export function nameCore(name) {
  const words = name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean)
  while (words.length > 1 && SUFFIXES.has(words[words.length - 1])) words.pop()
  return words.join(' ')
}

/** True when `registryName` starts with every word of `seedName`, in order. */
export function namesMatch(seedName, registryName) {
  const seed = nameCore(seedName)
  const registry = nameCore(registryName)
  return seed.length >= 3 && (registry === seed || registry.startsWith(`${seed} `))
}

/** Distinct, non-empty names from the seed, in the order of `fields`. */
export function seedNames(seed, fields) {
  const names = []
  for (const name of fields.map((field) => seed[field])) {
    if (name && !names.some((n) => nameCore(n) === nameCore(name))) names.push(name)
  }
  return names
}
