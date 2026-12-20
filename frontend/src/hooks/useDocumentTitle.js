import { usePageMeta } from '@/hooks/usePageMeta'

/** Sets `document.title` and page SEO/canonical metadata, restoring title on unmount. */
export function useDocumentTitle(title, { suffix = true, canonical = false, ...rest } = {}) {
  usePageMeta({ title, suffix, canonical, ...rest })
}

/** Same, for non-public/utility routes (cart, checkout, account, search, 404). */
export function usePrivateTitle(title, rest = {}) {
  usePageMeta({ title, suffix: true, canonical: false, noIndex: true, ...rest })
}

export default useDocumentTitle
