import { useEffect } from 'react'

const BASE_TITLE = 'Raheman Perfumes'
const CANONICAL_ORIGIN = 'https://rahemanperfumes.in'

function normalizeCanonicalPath(path) {
  if (!path || path === '/') return '/'
  const cleanPath = String(path).split('?')[0].split('#')[0]
  if (!cleanPath || cleanPath === '/') return '/'
  return cleanPath.endsWith('/') ? cleanPath.slice(0, -1) : cleanPath
}

function setCanonicalElement(canonical) {
  let link = document.querySelector('link[rel="canonical"]')
  if (!canonical) {
    if (link) link.remove()
    return
  }

  const targetPath =
    typeof canonical === 'string'
      ? normalizeCanonicalPath(canonical)
      : normalizeCanonicalPath(window.location.pathname)
  const href = `${CANONICAL_ORIGIN}${targetPath}`

  if (!link) {
    link = document.createElement('link')
    link.setAttribute('rel', 'canonical')
    document.head.appendChild(link)
  }
  link.setAttribute('href', href)
}

/** Sets `document.title` and manages `<link rel="canonical">`, restoring title on unmount. */
export function useDocumentTitle(title, { suffix = true, canonical = false } = {}) {
  useEffect(() => {
    const previous = document.title
    document.title = title ? (suffix ? `${title} | ${BASE_TITLE}` : title) : BASE_TITLE
    setCanonicalElement(canonical)
    return () => {
      document.title = previous
    }
  }, [title, suffix, canonical])
}

/** Same, but for pages that are not public (cart, checkout, account). */
export function usePrivateTitle(title) {
  useDocumentTitle(title, { suffix: false, canonical: false })
}

export default useDocumentTitle
