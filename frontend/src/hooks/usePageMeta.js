import { useEffect } from 'react'
import { API_ORIGIN } from '@/lib/api'

export const SITE_NAME = 'Raheman Perfumes'
export const CANONICAL_ORIGIN = 'https://rahemanperfumes.in'
export const DEFAULT_IMAGE = `${CANONICAL_ORIGIN}/hero-white.jpg`
export const DEFAULT_DESCRIPTION =
  'RAHEMAN PERFUMES — Original branded perfumes, pure attars, inspired blends and curated combos made with pure French oils.'

function normalizeCanonicalPath(path) {
  if (!path || path === '/') return '/'
  const cleanPath = String(path).split('?')[0].split('#')[0]
  if (!cleanPath || cleanPath === '/') return '/'
  return cleanPath.endsWith('/') ? cleanPath.slice(0, -1) : cleanPath
}

export function resolveCanonicalUrl(canonical) {
  if (!canonical) return null
  const targetPath =
    typeof canonical === 'string'
      ? normalizeCanonicalPath(canonical)
      : normalizeCanonicalPath(window.location.pathname)
  return `${CANONICAL_ORIGIN}${targetPath}`
}

export function resolveSocialImageUrl(image) {
  if (!image || typeof image !== 'string') return DEFAULT_IMAGE
  const trimmed = image.trim()
  if (!trimmed) return DEFAULT_IMAGE
  if (/^https?:\/\//i.test(trimmed)) return trimmed
  if (trimmed.startsWith('/api/uploads/') && API_ORIGIN) {
    return `${API_ORIGIN}${trimmed}`
  }
  return `${CANONICAL_ORIGIN}${trimmed.startsWith('/') ? trimmed : `/${trimmed}`}`
}

function setCanonicalElement(canonicalUrl) {
  const existing = document.head.querySelectorAll('link[rel="canonical"]')
  if (!canonicalUrl) {
    existing.forEach((el) => el.remove())
    return
  }
  let link = existing[0]
  if (!link) {
    link = document.createElement('link')
    link.setAttribute('rel', 'canonical')
    document.head.appendChild(link)
  }
  for (let i = 1; i < existing.length; i += 1) existing[i].remove()
  link.setAttribute('href', canonicalUrl)
}

function upsertMeta(attrName, attrValue, content) {
  const existing = document.head.querySelectorAll(`meta[${attrName}="${attrValue}"]`)
  if (!content) {
    existing.forEach((el) => el.remove())
    return
  }
  let el = existing[0]
  if (!el) {
    el = document.createElement('meta')
    el.setAttribute(attrName, attrValue)
    document.head.appendChild(el)
  }
  for (let i = 1; i < existing.length; i += 1) existing[i].remove()
  el.setAttribute('content', content)
}

const SOCIAL_META_KEYS = [
  ['property', 'og:title'],
  ['property', 'og:description'],
  ['property', 'og:image'],
  ['property', 'og:url'],
  ['property', 'og:type'],
  ['property', 'og:site_name'],
  ['name', 'twitter:card'],
  ['name', 'twitter:title'],
  ['name', 'twitter:description'],
  ['name', 'twitter:image'],
]

/**
 * Manages document `<title>`, `<meta name="description">`, `<link rel="canonical">`,
 * Open Graph tags, Twitter Card tags, and optional `noindex` handling for private/404 routes.
 */
export function usePageMeta({
  title,
  suffix = true,
  description,
  canonical = false,
  image,
  type = 'website',
  twitterCard = 'summary_large_image',
  noIndex = false,
} = {}) {
  useEffect(() => {
    const previousTitle = document.title
    const fullTitle = title ? (suffix ? `${title} | ${SITE_NAME}` : title) : SITE_NAME
    document.title = fullTitle

    const canonicalUrl = noIndex ? null : resolveCanonicalUrl(canonical)
    setCanonicalElement(canonicalUrl)

    const resolvedDescription = (description || DEFAULT_DESCRIPTION).trim()
    upsertMeta('name', 'description', resolvedDescription)
    upsertMeta('name', 'robots', noIndex ? 'noindex, nofollow' : null)

    if (canonicalUrl) {
      const resolvedImage = resolveSocialImageUrl(image)
      upsertMeta('property', 'og:title', fullTitle)
      upsertMeta('property', 'og:description', resolvedDescription)
      upsertMeta('property', 'og:image', resolvedImage)
      upsertMeta('property', 'og:url', canonicalUrl)
      upsertMeta('property', 'og:type', type)
      upsertMeta('property', 'og:site_name', SITE_NAME)

      upsertMeta('name', 'twitter:card', twitterCard)
      upsertMeta('name', 'twitter:title', fullTitle)
      upsertMeta('name', 'twitter:description', resolvedDescription)
      upsertMeta('name', 'twitter:image', resolvedImage)
    } else {
      // Private, search, or non-existent pages must not keep stale social preview tags.
      SOCIAL_META_KEYS.forEach(([attrName, attrValue]) => upsertMeta(attrName, attrValue, null))
    }

    return () => {
      document.title = previousTitle
    }
  }, [title, suffix, description, canonical, image, type, twitterCard, noIndex])
}

export default usePageMeta
