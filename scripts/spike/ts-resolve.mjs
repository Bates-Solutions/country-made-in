/**
 * Lets the spike import the extension's own TypeScript (the identity extractor, the
 * country resolver) under plain Node. Node strips the types itself; what it will not do
 * is resolve the extension-less relative imports Vite allows, so this adds `.ts` when a
 * relative specifier fails as written. Spike-only: nothing shipped depends on it.
 */
import { registerHooks } from 'node:module'

registerHooks({
  resolve(specifier, context, nextResolve) {
    try {
      return nextResolve(specifier, context)
    } catch (error) {
      if (!specifier.startsWith('.') || /\.[cm]?[jt]s$/.test(specifier)) throw error
      return nextResolve(`${specifier}.ts`, context)
    }
  },
})
