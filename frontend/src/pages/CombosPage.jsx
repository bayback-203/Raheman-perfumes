import { useMemo, useState } from 'react'
import { useParams } from '@/components/ui/AppLink'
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
  const { boxSlug } = useParams()
  const dedicatedCombos = useCombos()
  const loading = useCatalogueLoading()
  const [hasGiftFormats, setHasGiftFormats] = useState(false)

  const catalogue = useCatalogue({
    baseProducts: dedicatedCombos,
    initialFilters: { tier: ['Combo'] },
    pageSize: 24,
  })

  usePageMeta({
    title: 'Perfume Combos & Gift Sets',
    description:
      'Shop curated perfume combos and fragrance gift sets at Raheman Perfumes. Pair complementary scents, save on bundles and gift luxury fragrances.',
    canonical: boxSlug ? `/combos/${boxSlug}` : '/combos',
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

  const showCatalogue = !boxSlug && (!hasGiftFormats || dedicatedCombos.length > 0)

  return (
    <>
      <ShopBanner
        collection="combos"
        title="Perfume Combos & Gift Sets"
        subtitle="Curated perfume combos and multi-bottle gift sets at Raheman Perfumes. Choose a box format to build your own combo or browse curated sets below."
      />

      <GiftSetBuilder onHasPackages={setHasGiftFormats} />

      {showCatalogue && (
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
      )}
    </>
  )
}

export default CombosPage
