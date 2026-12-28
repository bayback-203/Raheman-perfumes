import { useMemo } from 'react'
import { ShopBanner } from '@/components/product/ShopBanner'
import { GiftSetBuilder } from '@/components/product/GiftSetBuilder'
import { CatalogueView } from '@/components/product/CatalogueView'
import { useCatalogue } from '@/hooks/useCatalogue'
import { usePageMeta } from '@/hooks/usePageMeta'
import { useJsonLd, buildBreadcrumbSchema } from '@/hooks/useJsonLd'
import { useCombos, useCatalogueLoading } from '@/store/catalogueStore'

/**
 * Curated Combos & Gift Sets page (`/combos`).
 */
export function CombosPage() {
  const dedicatedCombos = useCombos()
  const loading = useCatalogueLoading()

  const catalogue = useCatalogue({
    baseProducts: dedicatedCombos,
    initialFilters: { tier: ['Combo'] },
    pageSize: 24,
  })

  usePageMeta({
    title: 'Perfume Combos & Gift Sets',
    description:
      'Shop curated perfume combos and fragrance gift sets at Raheman Perfumes. Pair complementary scents, save on bundles and gift luxury fragrances.',
    canonical: '/combos',
    image: '/pillar-combos.jpg',
  })
  const breadcrumbSchema = useMemo(
    () =>
      buildBreadcrumbSchema([
        { label: 'Home', to: '/' },
        { label: 'Shop', to: '/shop' },
        { label: 'Perfume Combos & Gift Sets', to: '/combos' },
      ]),
    [],
  )
  useJsonLd('breadcrumb', breadcrumbSchema)

  return (
    <>
      <ShopBanner
        collection="combos"
        title="Perfume Combos & Gift Sets"
        subtitle="Curated perfume combos and multi-bottle gift sets at Raheman Perfumes. Browse available sets below or explore individual fragrances and bakhoor packs."
      />

      <GiftSetBuilder />

      <CatalogueView
        catalogue={catalogue}
        loading={loading}
        emptyImage="/states/state-combos-coming.png"
        emptyTitle="Curated Combo Sets Coming Soon"
        emptyDescription="Combo bundles are being curated. In the meantime, explore our Original Branded Perfumes, Bakhoor collections, or Bottle Size Guide."
        lockTier
        relatedLinks={[
          { label: 'Original Branded Perfumes', to: '/shop/originals' },
          { label: 'Bakhoor Collection', to: '/shop/bakhoor' },
          { label: 'Bottle Size Guide', to: '/pages/size-guide' },
          { label: 'Active Offers & Deals', to: '/offers' },
        ]}
      />
    </>
  )
}

export default CombosPage
