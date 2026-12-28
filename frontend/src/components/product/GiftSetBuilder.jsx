import { useEffect, useMemo, useState } from 'react'
import cn from '@/lib/cn'
import { formatPrice } from '@/lib/format'
import { Icon } from '@/components/ui/Icon'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { productImage } from '@/data/productImages'
import { productService } from '@/services/productService'
import { useCatalogueProducts } from '@/store/catalogueStore'
import useCartStore from '@/store/cartStore'
import useUiStore, { toast } from '@/store/uiStore'

function parseMl(size = '') {
  const match = String(size).match(/(\d+(?:\.\d+)?)\s*ml/i)
  if (match) return Number(match[1]) || 0
  const fallback = parseFloat(String(size))
  return Number.isFinite(fallback) ? fallback : 0
}

function packagePriceLabel(pkg) {
  if (pkg.pricingMode === 'fixed') return `${formatPrice(pkg.boxPrice)} Fixed`
  const bits = ['Sum of bottles']
  if (pkg.discountPercent > 0) bits.push(`${pkg.discountPercent}% off`)
  if (pkg.boxFee > 0) bits.push(`+${formatPrice(pkg.boxFee)} box`)
  return bits.join(' · ')
}

function computeGiftSetPrice(pkg, selectedItems) {
  const sumPrice = selectedItems.reduce((s, item) => s + Number(item.price || 0) * (item.qty || 1), 0)
  const sumMrp = selectedItems.reduce((s, item) => s + Number(item.mrp || item.price || 0) * (item.qty || 1), 0)
  const total =
    pkg.pricingMode === 'fixed'
      ? Math.max(0, Number(pkg.boxPrice) || 0)
      : Math.max(0, sumPrice - Math.round((sumPrice * (Number(pkg.discountPercent) || 0)) / 100) + (Number(pkg.boxFee) || 0))
  return { sumPrice, sumMrp, total }
}

/**
 * Storefront Custom Gift Set Packages & Interactive Box Builder (`/combos`).
 * Renders live packages managed from Admin → Gift Sets.
 */
export function GiftSetBuilder() {
  const products = useCatalogueProducts()
  const addGiftSet = useCartStore((s) => s.addGiftSet)
  const openCartDrawer = useUiStore((s) => s.openCartDrawer)

  const [packages, setPackages] = useState([])
  const [loading, setLoading] = useState(true)
  const [activePkg, setActivePkg] = useState(null)
  const [selected, setSelected] = useState([])
  const [search, setSearch] = useState('')
  const [note, setNote] = useState('')

  useEffect(() => {
    let cancelled = false
    productService
      .giftSets()
      .then((rows) => {
        if (!cancelled) setPackages(Array.isArray(rows) ? rows : [])
      })
      .catch(() => {
        if (!cancelled) setPackages([])
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const openBuilder = (pkg) => {
    setActivePkg(pkg)
    setSelected([])
    setSearch('')
    setNote('')
  }

  const closeBuilder = () => {
    setActivePkg(null)
    setSelected([])
    setSearch('')
    setNote('')
  }

  // Eligible product variants for the active gift set package
  const eligibleOptions = useMemo(() => {
    if (!activePkg) return []
    const allowedSizesLower = (activePkg.allowedSizes ?? []).map((s) => String(s).trim().toLowerCase())
    const allowedTiersLower = (activePkg.allowedTiers ?? []).map((t) => String(t).trim().toLowerCase())
    const q = search.trim().toLowerCase()

    const list = []
    for (const product of products) {
      if (!product || product.comingSoon || product.status === 'Draft' || product.inStock === false) continue
      if (allowedTiersLower.length > 0 && !allowedTiersLower.includes(String(product.tier).toLowerCase())) continue
      if (q) {
        const hay = `${product.name} ${product.brand} ${product.family} ${product.tier}`.toLowerCase()
        if (!hay.includes(q)) continue
      }

      const validVolumes = (product.volumes ?? []).filter((vol) => {
        if (allowedSizesLower.length > 0 && !allowedSizesLower.includes(String(vol.size).trim().toLowerCase())) {
          return false
        }
        if (activePkg.maxItemPrice != null && Number(vol.price) > Number(activePkg.maxItemPrice)) {
          return false
        }
        return true
      })

      if (validVolumes.length > 0) {
        list.push({ product, validVolumes })
      }
    }
    return list
  }, [activePkg, products, search])

  const totalBottles = selected.length
  const totalMl = useMemo(() => selected.reduce((sum, entry) => sum + parseMl(entry.size), 0), [selected])
  const totals = useMemo(
    () => (activePkg ? computeGiftSetPrice(activePkg, selected) : { sumPrice: 0, sumMrp: 0, total: 0 }),
    [activePkg, selected],
  )

  const handleAddBottle = (product, vol) => {
    if (!activePkg) return
    if (totalBottles >= activePkg.maxBottles) {
      toast({ title: `Box is full (max ${activePkg.maxBottles} bottles)`, tone: 'error' })
      return
    }
    const volMl = parseMl(vol.size)
    if (activePkg.maxTotalMl != null && totalMl + volMl > Number(activePkg.maxTotalMl)) {
      toast({
        title: `Exceeds ${activePkg.maxTotalMl}ml capacity`,
        description: `Adding ${vol.size} would bring the box to ${totalMl + volMl}ml.`,
        tone: 'error',
      })
      return
    }
    if (activePkg.maxTotalPrice != null && totals.sumPrice + Number(vol.price) > Number(activePkg.maxTotalPrice)) {
      toast({
        title: `Exceeds ${formatPrice(activePkg.maxTotalPrice)} box limit`,
        description: `This bottle brings your selection value to ${formatPrice(totals.sumPrice + Number(vol.price))}.`,
        tone: 'error',
      })
      return
    }

    const usedOfProduct = selected.filter((s) => s.productId === product.id).length
    if (typeof product.stockLeft === 'number' && usedOfProduct + 1 > product.stockLeft) {
      toast({ title: `Only ${product.stockLeft} in stock for ${product.name}`, tone: 'error' })
      return
    }

    setSelected((cur) => [
      ...cur,
      {
        key: `${product.id}:${vol.size}:${Date.now()}:${Math.random()}`,
        productId: product.id,
        slug: product.slug,
        name: product.name,
        size: vol.size,
        price: Number(vol.price),
        mrp: Number(vol.mrp || vol.price),
        image: productImage(product, { width: 160 }).src,
        qty: 1,
      },
    ])
  }

  const handleRemoveBottle = (key) => {
    setSelected((cur) => cur.filter((entry) => entry.key !== key))
  }

  const canCheckout =
    activePkg &&
    totalBottles >= activePkg.minBottles &&
    totalBottles <= activePkg.maxBottles &&
    (activePkg.maxTotalMl == null || totalMl <= Number(activePkg.maxTotalMl)) &&
    (activePkg.maxTotalPrice == null || totals.sumPrice <= Number(activePkg.maxTotalPrice))

  const handleAddToBag = () => {
    if (!canCheckout || !activePkg) return
    addGiftSet(activePkg, selected, { totalMl, note: note.trim() })
    toast({
      title: 'Custom Gift Set added to bag',
      description: `${activePkg.name} · ${totalBottles} bottles`,
    })
    closeBuilder()
    openCartDrawer()
  }

  if (loading || packages.length === 0) return null

  return (
    <section className="shell pt-10 pb-6">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-label-sm font-bold uppercase tracking-[0.2em] text-brand-goldDark">Customize Your Box</p>
          <h2 className="mt-1 font-serif text-headline-md font-semibold text-brand-charcoal">
            Build Your Own Gift Set
          </h2>
          <p className="mt-1 max-w-2xl text-body-sm text-brand-muted">
            Pick any box package below and fill it with your favorite in-stock fragrances according to the box capacity and bottle rules.
          </p>
        </div>
      </div>

      <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {packages.map((pkg) => (
          <article
            key={pkg.id}
            className="flex flex-col overflow-hidden rounded-2xl border border-[#EFE3CF] bg-gradient-to-b from-white via-[#FFFDF9] to-[#FDF6EB]/90 shadow-card transition hover:-translate-y-0.5 hover:border-brand-gold/70"
          >
            {pkg.image ? (
              <div className="aspect-[16/9] w-full overflow-hidden bg-brand-cream">
                <img src={pkg.image} alt={pkg.name} className="h-full w-full object-cover" loading="lazy" />
              </div>
            ) : null}

            <div className="flex flex-1 flex-col p-5">
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-serif text-xl font-semibold text-brand-charcoal">{pkg.name}</h3>
                {pkg.badge && (
                  <span className="shrink-0 rounded-full bg-brand-gold/20 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-brand-goldDark">
                    {pkg.badge}
                  </span>
                )}
              </div>

              <p className="mt-1 text-body-md font-semibold text-brand-goldDark">{packagePriceLabel(pkg)}</p>

              {pkg.description && (
                <p className="mt-2 text-body-sm leading-relaxed text-brand-muted">{pkg.description}</p>
              )}

              <div className="mt-4 flex flex-wrap gap-1.5 text-[11px] font-medium text-brand-charcoal">
                <span className="rounded-full border border-brand-border bg-white px-2.5 py-0.5">
                  {pkg.minBottles === pkg.maxBottles
                    ? `${pkg.minBottles} bottles`
                    : `${pkg.minBottles}–${pkg.maxBottles} bottles`}
                </span>
                {pkg.maxTotalMl != null && (
                  <span className="rounded-full border border-brand-border bg-white px-2.5 py-0.5">
                    Max {pkg.maxTotalMl}ml total
                  </span>
                )}
                {pkg.maxItemPrice != null && (
                  <span className="rounded-full border border-brand-border bg-white px-2.5 py-0.5">
                    Up to {formatPrice(pkg.maxItemPrice)}/bottle
                  </span>
                )}
                {pkg.maxTotalPrice != null && (
                  <span className="rounded-full border border-brand-border bg-white px-2.5 py-0.5">
                    Up to {formatPrice(pkg.maxTotalPrice)} value
                  </span>
                )}
                {pkg.allowedSizes?.length > 0 && (
                  <span className="rounded-full border border-brand-border bg-white px-2.5 py-0.5">
                    Sizes: {pkg.allowedSizes.join(', ')}
                  </span>
                )}
                {pkg.allowedTiers?.length > 0 && (
                  <span className="rounded-full border border-brand-border bg-white px-2.5 py-0.5">
                    {pkg.allowedTiers.join(' · ')}
                  </span>
                )}
              </div>

              {pkg.terms && (
                <p className="mt-3 text-[12px] text-brand-muted">{pkg.terms}</p>
              )}

              <div className="mt-auto pt-5">
                <Button variant="primary" className="w-full" onClick={() => openBuilder(pkg)}>
                  <Icon name="gift" className="h-4 w-4" />
                  Customize This Box
                </Button>
              </div>
            </div>
          </article>
        ))}
      </div>

      {/* Interactive Gift Box Customizer Modal */}
      <Modal
        open={Boolean(activePkg)}
        onClose={closeBuilder}
        size="xl"
        title={activePkg ? `Customize: ${activePkg.name}` : 'Customize Gift Set'}
      >
        {activePkg && (
          <div className="grid gap-6 lg:grid-cols-[1.25fr_0.9fr]">
            {/* Left: Eligible in-stock bottles */}
            <div className="flex flex-col">
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search eligible fragrances…"
                className="w-full rounded-lg border border-brand-border bg-white px-3.5 py-2 text-body-sm text-brand-charcoal outline-none focus:border-brand-gold"
              />

              <div className="mt-4 max-h-[420px] space-y-3 overflow-y-auto pr-1">
                {eligibleOptions.length === 0 ? (
                  <p className="py-10 text-center text-body-sm text-brand-muted">
                    No in-stock fragrances match this package&apos;s rules or your search.
                  </p>
                ) : (
                  eligibleOptions.map(({ product, validVolumes }) => (
                    <div
                      key={product.id}
                      className="flex flex-col gap-3 rounded-xl border border-brand-border bg-white p-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={productImage(product, { width: 120 }).src}
                          alt={product.name}
                          className="h-12 w-12 shrink-0 rounded-lg object-cover bg-brand-cream"
                          loading="lazy"
                        />
                        <div className="min-w-0">
                          <p className="truncate font-manrope text-body-sm font-semibold text-brand-charcoal">
                            {product.name}
                          </p>
                          <p className="truncate text-[11px] text-brand-muted">
                            {[product.brand, product.tier, product.family].filter(Boolean).join(' · ')}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1.5 sm:justify-end">
                        {validVolumes.map((vol) => (
                          <button
                            key={vol.size}
                            type="button"
                            onClick={() => handleAddBottle(product, vol)}
                            disabled={totalBottles >= activePkg.maxBottles}
                            className={cn(
                              'rounded-full border px-3 py-1 text-[11px] font-semibold transition',
                              totalBottles >= activePkg.maxBottles
                                ? 'cursor-not-allowed border-brand-border text-brand-muted opacity-50'
                                : 'border-brand-charcoal/30 bg-brand-cream/40 text-brand-charcoal hover:border-brand-charcoal hover:bg-brand-charcoal hover:text-white',
                            )}
                          >
                            + {vol.size} · {formatPrice(vol.price)}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Right: Your Box Summary */}
            <div className="flex flex-col rounded-xl border border-[#EFE3CF] bg-[#FFFDF9] p-4">
              <div className="space-y-2 border-b border-brand-border/70 pb-3">
                <div className="flex items-center justify-between text-body-sm font-semibold text-brand-charcoal">
                  <span>Bottles selected</span>
                  <span>
                    {totalBottles} / {activePkg.maxBottles}
                    {activePkg.minBottles < activePkg.maxBottles ? ` (min ${activePkg.minBottles})` : ''}
                  </span>
                </div>
                {activePkg.maxTotalMl != null && (
                  <div className="flex items-center justify-between text-body-sm text-brand-muted">
                    <span>Box capacity</span>
                    <span className="font-semibold text-brand-charcoal">
                      {totalMl}ml / {activePkg.maxTotalMl}ml
                    </span>
                  </div>
                )}
                {activePkg.maxTotalPrice != null && (
                  <div className="flex items-center justify-between text-body-sm text-brand-muted">
                    <span>Selection value limit</span>
                    <span className="font-semibold text-brand-charcoal">
                      {formatPrice(totals.sumPrice)} / {formatPrice(activePkg.maxTotalPrice)}
                    </span>
                  </div>
                )}
              </div>

              <div className="mt-3 flex-1 space-y-2 overflow-y-auto max-h-56 pr-1">
                {selected.length === 0 ? (
                  <p className="py-8 text-center text-body-sm text-brand-muted">
                    Select {activePkg.minBottles === activePkg.maxBottles ? activePkg.minBottles : `${activePkg.minBottles}–${activePkg.maxBottles}`} bottles from the list to fill your box.
                  </p>
                ) : (
                  selected.map((entry, idx) => (
                    <div
                      key={entry.key}
                      className="flex items-center justify-between gap-2 rounded-lg border border-brand-border bg-white px-3 py-2"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-body-sm font-semibold text-brand-charcoal">
                          {idx + 1}. {entry.name}
                        </p>
                        <p className="text-[11px] text-brand-muted">
                          {entry.size} · {formatPrice(entry.price)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveBottle(entry.key)}
                        aria-label={`Remove ${entry.name}`}
                        className="rounded p-1 text-brand-muted hover:bg-brand-cream hover:text-[#C81E1E]"
                      >
                        <Icon name="close" className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>

              <div className="mt-3 border-t border-brand-border/70 pt-3">
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-brand-muted">
                  Gift card note (optional)
                </label>
                <input
                  type="text"
                  maxLength={180}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Write a short message for the recipient…"
                  className="mt-1.5 w-full rounded-lg border border-brand-border bg-white px-3 py-2 text-body-sm text-brand-charcoal outline-none focus:border-brand-gold"
                />

                <div className="mt-4 flex items-baseline justify-between">
                  <span className="text-body-sm font-medium text-brand-muted">Box Total</span>
                  <div className="flex items-baseline gap-2">
                    {totals.sumMrp > totals.total && (
                      <span className="text-body-sm text-[#C81E1E] line-through">{formatPrice(totals.sumMrp)}</span>
                    )}
                    <span className="font-inter text-xl font-semibold text-brand-charcoal">
                      {formatPrice(totals.total)}
                    </span>
                  </div>
                </div>

                <Button
                  variant="primary"
                  className="mt-4 w-full"
                  disabled={!canCheckout}
                  onClick={handleAddToBag}
                >
                  <Icon name="bag" className="h-4 w-4" />
                  {canCheckout
                    ? `Add Gift Set · ${formatPrice(totals.total)}`
                    : `Pick ${Math.max(0, activePkg.minBottles - totalBottles)} more bottle${activePkg.minBottles - totalBottles === 1 ? '' : 's'}`}
                </Button>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </section>
  )
}

export default GiftSetBuilder
