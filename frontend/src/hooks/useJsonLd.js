import { useEffect, useMemo } from 'react'
import { CANONICAL_ORIGIN, SITE_NAME, resolveSocialImageUrl } from '@/hooks/usePageMeta'

const MANAGED_ATTR = 'data-rp-schema'

const TIER_BREADCRUMB_MAP = {
  Original: { label: 'Original Perfumes', to: '/shop/originals' },
  Inspired: { label: 'Inspired Perfumes', to: '/shop/inspired' },
  Mixed: { label: 'Mixing Perfumes', to: '/shop/mixing' },
  Attar: { label: 'Pure Attars & Oils', to: '/shop/attars' },
  Bakhoor: { label: 'Bakhoor', to: '/shop/bakhoor' },
  Combo: { label: 'Combos & Gift Sets', to: '/combos' },
}

function escapeJsonLd(json) {
  return json
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
}

function serializeSchema(schema) {
  if (!schema || typeof schema !== 'object') return null
  if (Array.isArray(schema)) {
    const valid = schema.filter(Boolean)
    if (valid.length === 0) return null
    return escapeJsonLd(JSON.stringify(valid.length === 1 ? valid[0] : valid))
  }
  return escapeJsonLd(JSON.stringify(schema))
}

function removeSchemaNode(id) {
  document.head.querySelectorAll(`script[type="application/ld+json"][${MANAGED_ATTR}="${id}"]`).forEach((el) => {
    el.remove()
  })
}

/**
 * Injects and updates a keyed `<script type="application/ld+json">` tag in `<head>`,
 * preventing duplicates and removing the tag when `schema` is falsy or on unmount.
 */
export function useJsonLd(id, schema) {
  const serialized = useMemo(() => serializeSchema(schema), [schema])

  useEffect(() => {
    if (!id) return undefined
    if (!serialized) {
      removeSchemaNode(id)
      return undefined
    }

    const existing = document.head.querySelectorAll(
      `script[type="application/ld+json"][${MANAGED_ATTR}="${id}"]`,
    )
    let script = existing[0]
    if (!script) {
      script = document.createElement('script')
      script.setAttribute('type', 'application/ld+json')
      script.setAttribute(MANAGED_ATTR, id)
      document.head.appendChild(script)
    }
    for (let i = 1; i < existing.length; i += 1) existing[i].remove()
    if (script.textContent !== serialized) {
      script.textContent = serialized
    }

    return () => {
      removeSchemaNode(id)
    }
  }, [id, serialized])
}

export function buildOrganizationSchema() {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: SITE_NAME,
    url: `${CANONICAL_ORIGIN}/`,
    logo: `${CANONICAL_ORIGIN}/logo.png`,
  }
}

export function buildWebsiteSchema() {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: SITE_NAME,
    url: `${CANONICAL_ORIGIN}/`,
    potentialAction: {
      '@type': 'SearchAction',
      target: `${CANONICAL_ORIGIN}/search?q={search_term_string}`,
      'query-input': 'required name=search_term_string',
    },
  }
}

export function buildBreadcrumbSchema(items) {
  if (!Array.isArray(items) || items.length === 0) return null
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((entry, index) => {
      const path = entry.to || '/'
      const url = /^https?:\/\//i.test(path)
        ? path
        : `${CANONICAL_ORIGIN}${path === '/' ? '/' : path.startsWith('/') ? path : `/${path}`}`
      return {
        '@type': 'ListItem',
        position: index + 1,
        name: entry.label,
        item: url,
      }
    }),
  }
}

export function getProductBreadcrumbItems(product, slug, loading = false) {
  if (loading || !product?.name || product.status === 'Draft') return null
  if (product.slug && slug && product.slug !== slug) return null
  const tierCrumb = product.tier ? TIER_BREADCRUMB_MAP[product.tier] : null
  const canonicalPath = `/product/${product.slug ?? slug}`
  const items = [{ label: 'Home', to: '/' }, { label: 'Shop', to: '/shop' }]
  if (tierCrumb) items.push(tierCrumb)
  items.push({ label: product.name, to: canonicalPath })
  return items
}

export function buildProductBreadcrumbs(product, slug, loading = false) {
  const items = getProductBreadcrumbItems(product, slug, loading)
  return items ? buildBreadcrumbSchema(items) : null
}

export function buildProductSchema({
  product,
  slug,
  loading,
  variant,
  gallery = [],
  reviews = [],
  description,
}) {
  if (loading || !product || (product.slug && slug && product.slug !== slug)) return null
  if (product.comingSoon || product.status === 'Draft' || !product.name) return null

  const price = variant?.price ?? product.price
  if (typeof price !== 'number' || !Number.isFinite(price) || price <= 0) return null

  const stockLeft = typeof product.stockLeft === 'number' ? product.stockLeft : null
  const soldOut = product.inStock === false || stockLeft === 0
  const availability = soldOut
    ? 'https://schema.org/OutOfStock'
    : 'https://schema.org/InStock'

  const productUrl = `${CANONICAL_ORIGIN}/product/${product.slug ?? slug}`
  const images = gallery
    .map((shot) => resolveSocialImageUrl(shot?.src ?? shot))
    .filter(Boolean)

  const schema = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    url: productUrl,
    ...(description ? { description } : {}),
    ...(images.length > 0 ? { image: [...new Set(images)] } : {}),
    ...(product.brand && String(product.brand).trim()
      ? { brand: { '@type': 'Brand', name: String(product.brand).trim() } }
      : {}),
    ...(product.sku && String(product.sku).trim()
      ? { sku: String(product.sku).trim() }
      : {}),
    offers: {
      '@type': 'Offer',
      url: productUrl,
      priceCurrency: 'INR',
      price,
      availability,
    },
  }

  const validReviews = Array.isArray(reviews)
    ? reviews.filter(
        (r) =>
          r &&
          r.name &&
          r.body &&
          typeof r.rating === 'number' &&
          Number.isFinite(r.rating) &&
          r.rating > 0,
      )
    : []

  if (
    validReviews.length > 0 &&
    typeof product.rating === 'number' &&
    product.rating > 0 &&
    typeof product.reviewCount === 'number' &&
    product.reviewCount > 0
  ) {
    schema.aggregateRating = {
      '@type': 'AggregateRating',
      ratingValue: Number(product.rating.toFixed(1)),
      reviewCount: product.reviewCount,
    }
    schema.review = validReviews.map((r) => ({
      '@type': 'Review',
      author: { '@type': 'Person', name: String(r.name).trim() },
      reviewRating: {
        '@type': 'Rating',
        ratingValue: r.rating,
        bestRating: 5,
        worstRating: 1,
      },
      ...(r.title ? { name: String(r.title).trim() } : {}),
      reviewBody: String(r.body).trim(),
      ...(r.date ? { datePublished: String(r.date).slice(0, 10) } : {}),
    }))
  }

  return schema
}

export function buildFaqSchema(sections = []) {
  const mainEntity = []
  for (const section of sections) {
    if (section?.kind !== 'faq' || !Array.isArray(section.items)) continue
    for (const item of section.items) {
      const q = item?.question ?? item?.title
      const a = item?.answer ?? item?.body
      if (!q || !a) continue
      mainEntity.push({
        '@type': 'Question',
        name: String(q).trim(),
        acceptedAnswer: {
          '@type': 'Answer',
          text: String(a).trim(),
        },
      })
    }
  }
  if (mainEntity.length === 0) return null
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity,
  }
}

export function buildArticleSchema({
  title,
  description,
  url,
  datePublished,
  image,
} = {}) {
  if (!title || !url) return null
  const articleUrl = /^https?:\/\//i.test(url)
    ? url
    : `${CANONICAL_ORIGIN}${url.startsWith('/') ? url : `/${url}`}`
  return {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: title,
    ...(description ? { description } : {}),
    ...(datePublished ? { datePublished } : {}),
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': articleUrl,
    },
    image: resolveSocialImageUrl(image || '/compose.png'),
    author: {
      '@type': 'Organization',
      name: SITE_NAME,
      url: `${CANONICAL_ORIGIN}/`,
    },
    publisher: {
      '@type': 'Organization',
      name: SITE_NAME,
      logo: {
        '@type': 'ImageObject',
        url: `${CANONICAL_ORIGIN}/logo.png`,
      },
    },
  }
}

export default useJsonLd
