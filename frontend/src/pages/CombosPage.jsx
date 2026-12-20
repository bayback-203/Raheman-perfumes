import { useMemo } from 'react'
import { ShopBanner } from '@/components/product/ShopBanner'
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
      />

      <CatalogueView
        catalogue={catalogue}
        loading={loading}
        emptyImage="/states/state-combos-coming.png"
        emptyTitle="Curated Combo Sets Coming Soon"
        lockTier
      />
    </>
  )
}

export default CombosPage
