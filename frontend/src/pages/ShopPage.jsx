import { useMemo } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { CatalogueView } from '@/components/product/CatalogueView'
import { ShopBanner } from '@/components/product/ShopBanner'
import { useCatalogue } from '@/hooks/useCatalogue'
import { usePageMeta } from '@/hooks/usePageMeta'
import { useJsonLd, buildBreadcrumbSchema } from '@/hooks/useJsonLd'
import {
  useCatalogueProducts,
  useCategories,
  useCelebrities,
  useCarPerfumes,
  useBestsellers,
  useCombos,
  useCatalogueLoading,
} from '@/store/catalogueStore'
import { SHOP_NOTES } from '@/data/content'

/** Collection slug -> how to narrow the catalogue. */
const COLLECTION_RULES = {
  men: {
    filters: { gender: ['Men'] },
    title: "Men's Perfumes",
    subtitle: 'Woody, spicy, aromatic, and fresh Eau de Parfum picks curated for daily office wear and evening projection.',
    description:
      'Discover bold woody, fresh and spicy perfumes for men at Raheman Perfumes — curated for office wear, evenings and lasting everyday projection.',
    image: '/gender-men.jpg',
    relatedLinks: [
      { label: 'How To Choose Your Signature Scent', to: '/pages/journal/how-to-choose-signature-scent' },
      { label: 'Office Perfumes', to: '/shop/office' },
      { label: 'Date Night Perfumes', to: '/shop/date-night' },
      { label: 'Original Branded Perfumes', to: '/shop/originals' },
    ],
  },
  women: {
    filters: { gender: ['Women'] },
    title: "Women's Perfumes",
    subtitle: 'Floral, warm amber, and sweet gourmand fragrances selected for everyday wear and festive occasions.',
    description:
      'Explore elegant floral, warm amber and gourmand perfumes for women at Raheman Perfumes, crafted for timeless grace and lasting sillage.',
    image: '/gender-women.jpg',
    relatedLinks: [
      { label: 'How To Choose Your Signature Scent', to: '/pages/journal/how-to-choose-signature-scent' },
      { label: 'Understanding Fragrance Notes', to: '/pages/journal/top-middle-base-notes' },
      { label: 'Date Night Perfumes', to: '/shop/date-night' },
      { label: 'Everyday Perfumes', to: '/shop/everyday' },
    ],
  },
  unisex: {
    filters: { gender: ['Unisex'] },
    title: 'Unisex Signatures',
    subtitle: 'Versatile oud, amber, citrus, and musk fragrances balanced to suit all preferences and Indian weather.',
    description:
      'Shop versatile unisex perfumes blending oud, amber, bergamot and soft musk at Raheman Perfumes, balanced for everyday and evening wear.',
    image: '/gender-unisex.jpg',
    relatedLinks: [
      { label: 'Cambodian vs Hindi Oud', to: '/pages/journal/cambodian-vs-hindi-oud' },
      { label: 'Bakhoor Collection', to: '/shop/bakhoor' },
      { label: 'Oud Fragrances', to: '/shop?note=oud' },
      { label: 'Bottle Size Guide', to: '/pages/size-guide' },
    ],
  },
  original: {
    filters: { tier: ['Original'] },
    title: 'Original Perfumes',
    subtitle: 'Sealed designer and Middle Eastern Eau de Parfum & Extrait bottles sourced through official distributors.',
    description:
      'Shop 100% authentic original branded perfumes at Raheman Perfumes, sourced from official distributors with sealed packaging.',
    image: '/pillar-originals.jpg',
    relatedLinks: [
      { label: 'Understanding Fragrance Notes', to: '/pages/journal/top-middle-base-notes' },
      { label: 'Storing Perfume in Summer', to: '/pages/journal/storing-perfume-indian-summer' },
      { label: 'Inspired Perfumes', to: '/shop/inspired' },
      { label: 'About Raheman Perfumes', to: '/pages/about' },
    ],
  },
  originals: {
    filters: { tier: ['Original'] },
    title: 'Original Perfumes',
    subtitle: 'Sealed designer and Middle Eastern Eau de Parfum & Extrait bottles sourced through official distributors.',
    description:
      'Shop 100% authentic original branded perfumes at Raheman Perfumes, sourced from official distributors with sealed packaging.',
    image: '/pillar-originals.jpg',
    relatedLinks: [
      { label: 'Understanding Fragrance Notes', to: '/pages/journal/top-middle-base-notes' },
      { label: 'Storing Perfume in Summer', to: '/pages/journal/storing-perfume-indian-summer' },
      { label: 'Inspired Perfumes', to: '/shop/inspired' },
      { label: 'About Raheman Perfumes', to: '/pages/about' },
    ],
  },
  inspired: {
    filters: { tier: ['Inspired', 'Mixed'] },
    title: 'Inspired Perfumes',
    subtitle: 'High-concentration inspired blends crafted from pure French oils for long-lasting daily wear.',
    description:
      'Explore long-lasting inspired perfumes and high-concentration fragrance blends crafted at Raheman Perfumes for rich projection and lasting wear.',
    image: '/pillar-inspired.jpg',
    relatedLinks: [
      { label: 'Why Resting Perfumes Lasts Longer', to: '/pages/journal/why-resting-perfumes-lasts-longer' },
      { label: 'Fragrance FAQs', to: '/pages/faqs' },
      { label: 'Original Perfumes', to: '/shop/originals' },
      { label: 'Bottle Size Guide', to: '/pages/size-guide' },
    ],
  },
  mixing: {
    filters: { tier: ['Mixed'] },
    title: 'Mixing Perfumes',
    subtitle: 'In-house layered fragrance accords curated by Raheman Perfumes. Current custom-mix releases appear below when active.',
    emptyDescription: 'Custom mixing blends are currently offline. Explore our Inspired Perfumes or Original Perfumes.',
    description:
      'Explore custom mixing perfumes and layered scent accords blended in-house at Raheman Perfumes for distinctive depth and trail.',
    image: '/pillar-inspired.jpg',
    relatedLinks: [
      { label: 'Why Resting Perfumes Lasts Longer', to: '/pages/journal/why-resting-perfumes-lasts-longer' },
      { label: 'Inspired Perfumes', to: '/shop/inspired' },
      { label: 'Original Perfumes', to: '/shop/originals' },
    ],
  },
  mixed: {
    filters: { tier: ['Mixed'] },
    title: 'Mixing Perfumes',
    subtitle: 'In-house layered fragrance accords curated by Raheman Perfumes. Current custom-mix releases appear below when active.',
    emptyDescription: 'Custom mixing blends are currently offline. Explore our Inspired Perfumes or Original Perfumes.',
    description:
      'Explore custom mixing perfumes and layered scent accords blended in-house at Raheman Perfumes for distinctive depth and trail.',
    image: '/pillar-inspired.jpg',
  },
  attar: {
    filters: { tier: ['Attar'] },
    title: 'Pure Attars & Oils',
    subtitle: 'Traditional alcohol-free concentrated perfume oils. Available attar listings appear below when stocked.',
    emptyDescription: 'No pure attars are currently active online. Explore our Oud notes guide, Bakhoor collection, or Original Perfumes.',
    description:
      'Shop traditional alcohol-free pure attars and concentrated perfume oils including oud, rose and sandalwood blends crafted for skin.',
    image: '/pillar-attars.jpg',
    relatedLinks: [
      { label: 'Cambodian vs Hindi Oud', to: '/pages/journal/cambodian-vs-hindi-oud' },
      { label: 'Spot Real Sandalwood', to: '/pages/journal/sandalwood-spot-real-quality' },
      { label: 'Bakhoor Collection', to: '/shop/bakhoor' },
      { label: 'Fragrance FAQs', to: '/pages/faqs' },
    ],
  },
  attars: {
    filters: { tier: ['Attar'] },
    title: 'Pure Attars & Oils',
    subtitle: 'Traditional alcohol-free concentrated perfume oils. Available attar listings appear below when stocked.',
    emptyDescription: 'No pure attars are currently active online. Explore our Oud notes guide, Bakhoor collection, or Original Perfumes.',
    description:
      'Shop traditional alcohol-free pure attars and concentrated perfume oils including oud, rose and sandalwood blends crafted for skin.',
    image: '/pillar-attars.jpg',
    relatedLinks: [
      { label: 'Cambodian vs Hindi Oud', to: '/pages/journal/cambodian-vs-hindi-oud' },
      { label: 'Spot Real Sandalwood', to: '/pages/journal/sandalwood-spot-real-quality' },
      { label: 'Bakhoor Collection', to: '/shop/bakhoor' },
      { label: 'Fragrance FAQs', to: '/pages/faqs' },
    ],
  },
  celebrities: {
    filters: {},
    title: 'Celebrities Perfumes',
    subtitle: 'Statement celebrity-style perfumes curated for bold projection. Currently listed releases appear below.',
    emptyDescription: 'No celebrity picks are currently assigned. Browse our Bestsellers or Original Branded Perfumes.',
    description:
      'Discover signature celebrity fragrances and red-carpet style perfumes curated at Raheman Perfumes for bold, memorable presence.',
    image: '/pillar-originals.jpg',
    lockTier: true,
    relatedLinks: [
      { label: 'Bestsellers', to: '/shop/best-sellers' },
      { label: 'Original Branded Perfumes', to: '/shop/originals' },
      { label: 'Party Perfumes', to: '/shop/party' },
    ],
  },
  celebrity: {
    filters: {},
    title: 'Celebrities Perfumes',
    description:
      'Discover signature celebrity fragrances and red-carpet style perfumes curated at Raheman Perfumes for bold, memorable presence.',
    image: '/pillar-originals.jpg',
    lockTier: true,
  },
  'celebrity-perfumes': {
    filters: {},
    title: 'Celebrities Perfumes',
    description:
      'Discover signature celebrity fragrances and red-carpet style perfumes curated at Raheman Perfumes for bold, memorable presence.',
    image: '/pillar-originals.jpg',
    lockTier: true,
  },
  'car-perfumes': {
    filters: {},
    title: 'Car Perfumes',
    subtitle: 'Car fragrance diffusers and cabin scents designed for warm climates. Currently listed items appear below.',
    emptyDescription: 'No car perfumes are currently active online. Explore our Bakhoor home fragrances or Original Perfumes.',
    description:
      'Keep every drive fresh with long-lasting luxury car perfumes and hanging fragrance diffusers curated at Raheman Perfumes.',
    image: '/pillar-originals.jpg',
    lockTier: true,
    relatedLinks: [
      { label: 'Bakhoor Collection', to: '/shop/bakhoor' },
      { label: 'Original Perfumes', to: '/shop/originals' },
      { label: 'Aqua Fragrances', to: '/shop?note=aqua' },
    ],
  },
  'car-perfume': {
    filters: {},
    title: 'Car Perfumes',
    description:
      'Keep every drive fresh with long-lasting luxury car perfumes and hanging fragrance diffusers curated at Raheman Perfumes.',
    image: '/pillar-originals.jpg',
    lockTier: true,
  },
  car: {
    filters: {},
    title: 'Car Perfumes',
    description:
      'Keep every drive fresh with long-lasting luxury car perfumes and hanging fragrance diffusers curated at Raheman Perfumes.',
    image: '/pillar-originals.jpg',
    lockTier: true,
  },
  combo: {
    filters: { tier: ['Combo'] },
    title: 'Combos & Gift Sets',
    description:
      'Save on curated perfume combos and fragrance gift sets at Raheman Perfumes — ideal for gifting, layering and daily scent rotation.',
    image: '/pillar-combos.jpg',
  },
  combos: {
    filters: { tier: ['Combo'] },
    title: 'Combos & Gift Sets',
    description:
      'Save on curated perfume combos and fragrance gift sets at Raheman Perfumes — ideal for gifting, layering and daily scent rotation.',
    image: '/pillar-combos.jpg',
  },
  bakhoor: {
    filters: { tier: ['Bakhoor'] },
    title: 'Bakhoor',
    subtitle: 'Traditional Arabic oud and resin bakhoor incense crafted to scent living spaces and festive gatherings.',
    description:
      'Shop aromatic oud and resin bakhoor at Raheman Perfumes for rich traditional home fragrancing, celebrations and calm evenings.',
    image: '/pillar-bakhoor.jpg',
    relatedLinks: [
      { label: 'Cambodian vs Hindi Oud', to: '/pages/journal/cambodian-vs-hindi-oud' },
      { label: 'Oud Note Fragrances', to: '/shop?note=oud' },
      { label: 'Resins Collection', to: '/shop?note=resins' },
      { label: 'Original Perfumes', to: '/shop/originals' },
    ],
  },
  'best-sellers': {
    filters: { bestseller: true },
    title: 'Bestsellers',
    subtitle: 'Most-requested original perfumes and customer favourites selected from the Raheman Perfumes catalogue.',
    description:
      'Explore customer-favourite bestselling perfumes, pure attars and signature blends loved for lasting projection and versatility.',
    image: '/offer-white.jpg',
    relatedLinks: [
      { label: 'New Arrivals', to: '/shop/new-arrivals' },
      { label: 'Original Perfumes', to: '/shop/originals' },
      { label: 'Inspired Perfumes', to: '/shop/inspired' },
      { label: 'Perfume Guides', to: '/pages/journal' },
    ],
  },
  bestsellers: {
    filters: { bestseller: true },
    title: 'Bestsellers',
    description:
      'Explore customer-favourite bestselling perfumes, pure attars and signature blends loved for lasting projection and versatility.',
    image: '/offer-white.jpg',
  },
  bestseller: {
    filters: { bestseller: true },
    title: 'Bestsellers',
    description:
      'Explore customer-favourite bestselling perfumes, pure attars and signature blends loved for lasting projection and versatility.',
    image: '/offer-white.jpg',
  },
  'new-arrivals': {
    filters: { isNew: true },
    title: 'New Arrivals',
    subtitle: 'Latest fragrances and seasonal releases recently added to the Raheman Perfumes storefront.',
    description:
      'Discover the latest perfume arrivals, newly curated designer fragrances and fresh inspired blends at Raheman Perfumes.',
    image: '/pillar-inspired.jpg',
    relatedLinks: [
      { label: 'Bestsellers', to: '/shop/best-sellers' },
      { label: 'Original Perfumes', to: '/shop/originals' },
      { label: 'Offers & Deals', to: '/offers' },
    ],
  },
  new: {
    filters: { isNew: true },
    title: 'New Arrivals',
    description:
      'Discover the latest perfume arrivals, newly curated designer fragrances and fresh inspired blends at Raheman Perfumes.',
    image: '/pillar-inspired.jpg',
  },
  everyday: {
    filters: {},
    title: 'Everyday Perfumes',
    subtitle: 'Clean citrus, aquatic, floral, and musky scents suited for daily wear across warm Indian weather.',
    description:
      'Fresh, clean and easy-to-wear everyday perfumes curated at Raheman Perfumes for daily comfort from morning to evening.',
    image: '/occasion-everyday.jpg',
    occasionKeywords: ['everyday', 'daily', 'fresh', 'citrus', 'floral', 'musk', 'clean', 'bergamot', 'aqua', 'vetiver'],
    relatedLinks: [
      { label: 'How To Choose Your Signature Scent', to: '/pages/journal/how-to-choose-signature-scent' },
      { label: 'Storing Perfume in Summer', to: '/pages/journal/storing-perfume-indian-summer' },
      { label: 'Office Perfumes', to: '/shop/office' },
    ],
  },
  office: {
    filters: {},
    title: 'Office Perfumes',
    subtitle: 'Composed woody, bergamot, vetiver, and aromatic perfumes balanced for professional settings.',
    description:
      'Refined woody, citrus and aromatic office perfumes with balanced projection tailored for workdays, meetings and formal settings.',
    image: '/occasion-office.jpg',
    occasionKeywords: ['office', 'work', 'woody', 'vetiver', 'citrus', 'fresh', 'cedar', 'musk', 'aromatic', 'bergamot'],
    relatedLinks: [
      { label: 'How To Choose Your Signature Scent', to: '/pages/journal/how-to-choose-signature-scent' },
      { label: 'Everyday Perfumes', to: '/shop/everyday' },
      { label: 'Bottle Size Guide', to: '/pages/size-guide' },
    ],
  },
  party: {
    filters: {},
    title: 'Party Perfumes',
    subtitle: 'Rich oud, spice, amber, and gourmand perfumes built for evening celebrations and strong presence.',
    description:
      'Bold oud, spicy amber and gourmand party perfumes made to stand out through evening celebrations and late nights.',
    image: '/occasion-party.jpg',
    occasionKeywords: ['party', 'night', 'club', 'oriental', 'oud', 'spicy', 'amber', 'gourmand', 'sweet', 'vanilla', 'leather', 'tobacco'],
    relatedLinks: [
      { label: 'Date Night Perfumes', to: '/shop/date-night' },
      { label: 'Oud Fragrances', to: '/shop?note=oud' },
      { label: 'Understanding Fragrance Notes', to: '/pages/journal/top-middle-base-notes' },
    ],
  },
  sports: {
    filters: {},
    title: 'Sports Perfumes',
    subtitle: 'Crisp marine, citrus, and aquatic scents chosen for post-workout freshness and active days.',
    description:
      'Crisp aquatic, citrus and energizing sports perfumes built to keep you feeling fresh after workouts and active outdoor days.',
    image: '/occasion-sports.jpg',
    occasionKeywords: ['sport', 'sports', 'gym', 'fresh', 'citrus', 'aqua', 'aquatic', 'marine', 'ice', 'mint', 'lemon', 'bergamot'],
    relatedLinks: [
      { label: 'Aqua Fragrances', to: '/shop?note=aqua' },
      { label: 'Everyday Perfumes', to: '/shop/everyday' },
      { label: 'Storing Perfume in Summer', to: '/pages/journal/storing-perfume-indian-summer' },
    ],
  },
  'date-night': {
    filters: {},
    title: 'Date Night Perfumes',
    subtitle: 'Warm amber, vanilla, rose, and smoky oud fragrances selected for intimate evening wear.',
    description:
      'Warm amber, rose, vanilla and sensual oud date-night perfumes crafted for close encounters and memorable evenings.',
    image: '/occasion-date-night.jpg',
    occasionKeywords: ['date', 'romantic', 'evening', 'oriental', 'oud', 'rose', 'vanilla', 'amber', 'gourmand', 'musk', 'floral', 'jasmine', 'saffron'],
    relatedLinks: [
      { label: 'Understanding Fragrance Notes', to: '/pages/journal/top-middle-base-notes' },
      { label: 'Party Perfumes', to: '/shop/party' },
      { label: 'Amber Note Fragrances', to: '/shop?note=amber' },
    ],
  },
  college: {
    filters: {},
    title: 'College Perfumes',
    subtitle: 'Fresh citrus, sweet gourmand, and vibrant daily fragrances suited for campus wear.',
    description:
      'Vibrant, youthful and fresh college perfumes with effortless appeal for campus mornings, hangouts and casual days.',
    image: '/occasion-college.jpg',
    occasionKeywords: ['college', 'casual', 'youth', 'fresh', 'citrus', 'fruity', 'sweet', 'gourmand', 'floral', 'ice', 'aqua'],
    relatedLinks: [
      { label: 'Everyday Perfumes', to: '/shop/everyday' },
      { label: 'Bottle Size Guide', to: '/pages/size-guide' },
      { label: 'How To Choose Your Signature Scent', to: '/pages/journal/how-to-choose-signature-scent' },
    ],
  },
}

/**
 * Strict note-pyramid filter: ONLY shows perfumes whose Top, Heart, or Base
 * notes actually contain the requested note/oil (never falls back to unrelated
 * perfumes).
 */
function filterByNote(products, noteTerms) {
  if (!noteTerms?.length) return []
  const patterns = noteTerms.map(
    (term) => new RegExp(`\\b${String(term).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i'),
  )
  return products.filter((p) => {
    const pyramid = [
      ...(p.notes?.top ?? []),
      ...(p.notes?.heart ?? []),
      ...(p.notes?.base ?? []),
    ]
    return pyramid.some((entry) => {
      const text = String(entry ?? '').trim()
      return text && patterns.some((re) => re.test(text))
    })
  })
}

/** Match live catalogue items suited to an occasion (by admin explicit occasion tag, collection tag, family, notes, or copy). */
function filterByOccasion(products, slug, keywords) {
  if (!keywords?.length) return products
  const target = String(slug).toLowerCase()

  // 1. Explicit admin occasion matches:
  // If the admin explicitly marked fragrances for this occasion (in p.occasions or p.collections),
  // those explicitly justified perfumes take top priority!
  const explicitMatches = products.filter((p) => {
    if (Array.isArray(p.occasions) && p.occasions.some((o) => String(o).toLowerCase() === target)) {
      return true
    }
    if (Array.isArray(p.collections) && p.collections.some((c) => String(c).toLowerCase() === target)) {
      return true
    }
    return false
  })

  if (explicitMatches.length > 0) {
    return explicitMatches
  }

  // Fallback to keyword matching if admin has not yet assigned any products to this occasion
  const matched = products.filter((p) => {
    const haystack = [
      p.family,
      p.tagline,
      p.description,
      p.name,
      ...(p.notes?.top ?? []),
      ...(p.notes?.heart ?? []),
      ...(p.notes?.base ?? []),
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
    return keywords.some((kw) => haystack.includes(kw))
  })
  return matched
}

/**
 * The catalogue.
 *
 * `/shop` shows everything, `/shop/:collection` narrows to one of the curated
 * collections, and `?brand=` / `?family=` deep links pre-apply a facet.
 */
export function ShopPage() {
  const { collection } = useParams()
  const [searchParams] = useSearchParams()

  const rule = collection ? COLLECTION_RULES[collection] : null
  // Collection copy comes from the live taxonomy, so an admin-created category
  // gets its proper title and blurb without a code change.
  const categories = useCategories()
  const catalogueLoading = useCatalogueLoading()
  const category = collection ? categories.find((entry) => entry.slug === collection) : null

  const brandParam = searchParams.get('brand')
  const familyParam = searchParams.get('family')
  const noteParam = searchParams.get('note')
  const activeNote = noteParam ? SHOP_NOTES.find((n) => n.id === noteParam.toLowerCase()) : null

  const initialFilters = useMemo(() => {
    const base = { ...(rule?.filters ?? {}) }
    if (brandParam) base.brand = [brandParam]
    if (familyParam) base.family = [familyParam]
    return base
    // Recompute only when the route or the deep-link params actually change.
  }, [rule, brandParam, familyParam])

  const title = activeNote
    ? `${activeNote.label} Perfumes`
    : (rule?.title ?? (category ? category.label : 'All Fragrances'))
  const isValidCollection = !collection || Boolean(activeNote || rule || category)
  const categoryBlurb = category?.blurb?.trim() || undefined
  const metaDescription = activeNote
    ? `Explore ${activeNote.label.toLowerCase()} perfumes and fragrance blends at Raheman Perfumes — ${activeNote.mood} Shop curated scents matched to ${activeNote.label.toLowerCase()} notes.`
    : !collection
      ? 'Browse all fragrances at Raheman Perfumes — original branded perfumes, inspired blends, pure attars, bakhoor and perfume gift combos.'
      : (rule?.description ??
        categoryBlurb ??
        (category
          ? `Explore ${category.label} at Raheman Perfumes — curated fragrances crafted for lasting wear.`
          : undefined))
  const metaImage = activeNote?.image ?? rule?.image ?? category?.image ?? '/hero-white.jpg'

  usePageMeta({
    title: !collection ? 'Shop All Fragrances' : title,
    description: metaDescription,
    canonical: !collection || activeNote ? '/shop' : isValidCollection ? `/shop/${collection}` : false,
    image: metaImage,
    noIndex: !catalogueLoading && Boolean(collection) && !isValidCollection,
  })

  const breadcrumbSchema = useMemo(() => {
    if (collection && !activeNote && !isValidCollection) return null
    const items = [{ label: 'Home', to: '/' }, { label: 'Shop', to: '/shop' }]
    if (collection && !activeNote) {
      items.push({ label: title, to: `/shop/${collection}` })
    }
    return buildBreadcrumbSchema(items)
  }, [collection, activeNote, isValidCollection, title])
  useJsonLd('breadcrumb', breadcrumbSchema)

  // Deep-link params stay in the URL so filter links remain shareable; the
  // `key` below remounts the catalogue with fresh filters whenever they change.
  const collectionSubtitle = activeNote
    ? `${activeNote.mood} Browse fragrances containing ${activeNote.label.toLowerCase()} in their top, heart, or base notes.`
    : !collection
      ? 'Explore original branded perfumes, inspired blends, and aromatic bakhoor curated at Raheman Perfumes.'
      : (categoryBlurb ?? rule?.subtitle)

  const collectionLinks = activeNote
    ? [
        { label: 'Understanding Top, Middle & Base Notes', to: '/pages/journal/top-middle-base-notes' },
        { label: 'All Fragrances', to: '/shop' },
        { label: 'Original Perfumes', to: '/shop/originals' },
      ]
    : !collection
      ? [
          { label: 'How To Choose Your Signature Scent', to: '/pages/journal/how-to-choose-signature-scent' },
          { label: 'Original Perfumes', to: '/shop/originals' },
          { label: 'Bakhoor Collection', to: '/shop/bakhoor' },
          { label: 'Bottle Size Guide', to: '/pages/size-guide' },
        ]
      : (rule?.relatedLinks ?? [
          { label: 'Shop All Fragrances', to: '/shop' },
          { label: 'Perfume Guides', to: '/pages/journal' },
          { label: 'Fragrance FAQs', to: '/pages/faqs' },
        ])

  return (
    <ShopCatalogue
      key={`${collection ?? 'all'}-${brandParam ?? ''}-${familyParam ?? ''}-${noteParam ?? ''}`}
      title={title}
      subtitle={collectionSubtitle}
      emptyDescription={rule?.emptyDescription}
      relatedLinks={isValidCollection ? collectionLinks : []}
      initialFilters={initialFilters}
      collection={collection}
      activeNote={activeNote}
      occasionKeywords={activeNote ? null : rule?.occasionKeywords}
      bannerOverride={activeNote?.image}
      lockTierOverride={rule?.lockTier}
    />
  )
}

function ShopCatalogue({ title, subtitle, emptyDescription, relatedLinks = [], initialFilters, collection, activeNote, occasionKeywords, bannerOverride, lockTierOverride }) {
  const allProducts = useCatalogueProducts()
  const celebrityProducts = useCelebrities()
  const carPerfumeProducts = useCarPerfumes()
  const bestsellers = useBestsellers()
  const combos = useCombos()
  const catalogueLoading = useCatalogueLoading()
  const scopedProducts = useMemo(() => {
    if (activeNote) return filterByNote(allProducts, activeNote.keywords)
    if (collection === 'celebrities' || collection === 'celebrity' || collection === 'celebrity-perfumes') {
      return celebrityProducts
    }
    if (collection === 'car-perfumes' || collection === 'car-perfume' || collection === 'car') {
      return carPerfumeProducts
    }
    if (collection === 'best-sellers' || collection === 'bestsellers' || collection === 'bestseller') {
      return bestsellers
    }
    if (collection === 'combos' || collection === 'combo') {
      return combos
    }
    if (collection === 'new-arrivals' || collection === 'new') {
      return allProducts.filter((p) => p.isNew || p.badges?.includes('New'))
    }
    if (occasionKeywords) return filterByOccasion(allProducts, collection ?? '', occasionKeywords)
    return null
  }, [allProducts, activeNote, collection, occasionKeywords, celebrityProducts, carPerfumeProducts, bestsellers, combos])

  // No `baseProducts` for normal pages so the hook reads the live catalogue
  // directly; note routes strictly match Top/Heart/Base notes with zero fallback.
  const catalogue = useCatalogue({
    baseProducts: scopedProducts,
    initialFilters,
    pageSize: 24,
  })

  return (
    <>
      <ShopBanner
        collection={collection}
        title={title}
        subtitle={subtitle}
        imageOverride={bannerOverride}
      />

      <CatalogueView
        catalogue={catalogue}
        loading={catalogueLoading}
        emptyTitle={
          activeNote
            ? `No perfumes with ${activeNote.label} notes right now`
            : collection === 'best-sellers' || collection === 'bestsellers' || collection === 'bestseller'
              ? 'No bestsellers available right now'
              : 'Nothing in this collection matches those filters'
        }
        emptyDescription={emptyDescription}
        relatedLinks={relatedLinks}
        lockTier={lockTierOverride ?? !!initialFilters.tier}
      />
    </>
  )
}

/** Dedicated Originals page (route `/shop/originals` renders ShopPage). */
export function OriginalPerfumesPage() {
  const products = useCatalogueProducts()
  const catalogueLoading = useCatalogueLoading()
  const originals = useMemo(() => products.filter((product) => product.tier === 'Original'), [products])

  const catalogue = useCatalogue({
    baseProducts: originals,
    initialFilters: { tier: ['Original'] },
    pageSize: 24,
  })

  usePageMeta({
    title: 'Original Branded Perfumes',
    description:
      'Shop 100% authentic original branded perfumes at Raheman Perfumes. Sourced from official distributors with sealed packaging and verified authenticity.',
    canonical: '/shop/originals',
    image: '/pillar-originals.jpg',
  })
  const breadcrumbSchema = useMemo(
    () =>
      buildBreadcrumbSchema([
        { label: 'Home', to: '/' },
        { label: 'Shop', to: '/shop' },
        { label: 'Original Branded Perfumes', to: '/shop/originals' },
      ]),
    [],
  )
  useJsonLd('breadcrumb', breadcrumbSchema)

  return (
    <>
      <ShopBanner
        title="Original Branded Perfumes"
        subtitle="Sealed designer and Middle Eastern Eau de Parfum & Extrait bottles sourced through official distributors."
        collection="originals"
      />

      <CatalogueView
        catalogue={catalogue}
        loading={catalogueLoading}
        relatedLinks={[
          { label: 'Understanding Fragrance Notes', to: '/pages/journal/top-middle-base-notes' },
          { label: 'Storing Perfume in Summer', to: '/pages/journal/storing-perfume-indian-summer' },
          { label: 'Inspired Perfumes', to: '/shop/inspired' },
          { label: 'About Raheman Perfumes', to: '/pages/about' },
        ]}
        lockTier
      />
    </>
  )
}

/** Dedicated Inspired & Mixing page. */
export function InspiredMixingPage() {
  const products = useCatalogueProducts()
  const catalogueLoading = useCatalogueLoading()
  const inspired = useMemo(
    () => products.filter((product) => product.tier === 'Inspired' || product.tier === 'Mixed'),
    [products],
  )

  const catalogue = useCatalogue({ baseProducts: inspired, pageSize: 24 })

  usePageMeta({
    title: 'Inspired & Mixing Perfumes',
    description:
      'Explore long-lasting inspired perfumes and custom mixing blends crafted with concentrated perfume oils for rich projection and all-day wear.',
    canonical: '/shop/inspired',
    image: '/pillar-inspired.jpg',
  })
  const breadcrumbSchema = useMemo(
    () =>
      buildBreadcrumbSchema([
        { label: 'Home', to: '/' },
        { label: 'Shop', to: '/shop' },
        { label: 'Inspired & Mixing Perfumes', to: '/shop/inspired' },
      ]),
    [],
  )
  useJsonLd('breadcrumb', breadcrumbSchema)

  return (
    <>
      <ShopBanner
        title="Inspired Blends & Mixing Perfumes"
        subtitle="High-concentration inspired blends crafted from pure French oils for long-lasting daily wear."
        collection="inspired"
      />

      <CatalogueView
        catalogue={catalogue}
        loading={catalogueLoading}
        relatedLinks={[
          { label: 'Why Resting Perfumes Lasts Longer', to: '/pages/journal/why-resting-perfumes-lasts-longer' },
          { label: 'Fragrance FAQs', to: '/pages/faqs' },
          { label: 'Original Perfumes', to: '/shop/originals' },
          { label: 'Bottle Size Guide', to: '/pages/size-guide' },
        ]}
        lockTier
      />
    </>
  )
}

export default ShopPage
