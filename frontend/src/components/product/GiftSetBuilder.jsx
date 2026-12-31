import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from '@/components/ui/AppLink'
import cn from '@/lib/cn'
import { formatPrice } from '@/lib/format'
import { Icon } from '@/components/ui/Icon'
import { Button } from '@/components/ui/Button'
import { TierBadge } from '@/components/ui/Badge'
import { FlaconStage } from '@/components/product/FlaconArt'
import { productImage } from '@/data/productImages'
import { productService } from '@/services/productService'
import { useCatalogueProducts } from '@/store/catalogueStore'
import useCartStore from '@/store/cartStore'
import useUiStore, { toast } from '@/store/uiStore'

function normalizeSizeKey(size = '') {
  return String(size).replace(/\s+/g, '').trim().toLowerCase()
}

function parseMl(size = '') {
  const match = String(size).match(/(\d+(?:\.\d+)?)\s*ml/i)
  if (match) return Number(match[1]) || 0
  const fallback = parseFloat(String(size))
  return Number.isFinite(fallback) ? fallback : 0
}

function packagePriceLabel(pkg) {
  if (pkg.pricingMode === 'fixed') return `${formatPrice(pkg.boxPrice)} Fixed Box`
  const bits = ['Pay for what you pick']
  if (pkg.discountPercent > 0) bits.push(`${pkg.discountPercent}% combo off`)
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
 * Storefront Custom Combo / Gift Box Builder inside `/combos`.
 * Step 1: Pick a box format created by Admin.
 * Step 2: Sticky compact progress bar + full-width 6-column shop-style grid.
 */
export function GiftSetBuilder({ onHasPackages, className = '' }) {
  const { boxSlug } = useParams()
  const navigate = useNavigate()
  const products = useCatalogueProducts()
  const addGiftSet = useCartStore((s) => s.addGiftSet)
  const openCartDrawer = useUiStore((s) => s.openCartDrawer)

  const [packages, setPackages] = useState([])
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState([])
  const [search, setSearch] = useState('')
  const [tierFilter, setTierFilter] = useState('All')
  const [note, setNote] = useState('')

  const activePkg = useMemo(
    () => (boxSlug ? packages.find((p) => p.slug === boxSlug) ?? null : null),
    [boxSlug, packages],
  )

  useEffect(() => {
    setSelected([])
    setTierFilter('All')
    setSearch('')
    setNote('')
  }, [boxSlug])

  useEffect(() => {
    let cancelled = false
    productService
      .giftSets()
      .then((rows) => {
        if (cancelled) return
        const list = Array.isArray(rows) ? rows : []
        setPackages(list)
        onHasPackages?.(list.length > 0)
      })
      .catch(() => {
        if (!cancelled) {
          setPackages([])
          onHasPackages?.(false)
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [onHasPackages])

  const enterFormat = (pkg) => {
    navigate(`/combos/${pkg.slug}`)
  }

  const exitFormat = () => {
    navigate('/combos')
  }

  const availableTiers = useMemo(() => {
    if (!activePkg) return []
    const allowedTiersLower = (activePkg.allowedTiers ?? []).map((t) => String(t).trim().toLowerCase())
    const tiers = new Set()
    for (const p of products) {
      if (!p || p.comingSoon || p.status === 'Draft' || p.inStock === false) continue
      if (allowedTiersLower.length > 0 && !allowedTiersLower.includes(String(p.tier).toLowerCase())) continue
      if (p.tier) tiers.add(p.tier)
    }
    return ['All', ...tiers]
  }, [activePkg, products])

  const eligibleOptions = useMemo(() => {
    if (!activePkg) return []
    const allowedSizesNorm = (activePkg.allowedSizes ?? []).map(normalizeSizeKey).filter(Boolean)
    const allowedTiersLower = (activePkg.allowedTiers ?? []).map((t) => String(t).trim().toLowerCase())
    const q = search.trim().toLowerCase()

    const list = []
    for (const product of products) {
      if (!product || product.comingSoon || product.status === 'Draft' || product.inStock === false) continue
      if (allowedTiersLower.length > 0 && !allowedTiersLower.includes(String(product.tier).toLowerCase())) continue
      if (tierFilter !== 'All' && product.tier !== tierFilter) continue
      if (q) {
        const hay = `${product.name} ${product.brand} ${product.family} ${product.tier}`.toLowerCase()
        if (!hay.includes(q)) continue
      }

      const validVolumes = (product.volumes ?? []).filter((vol) => {
        if (allowedSizesNorm.length > 0 && !allowedSizesNorm.includes(normalizeSizeKey(vol.size))) {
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
  }, [activePkg, products, search, tierFilter])

  const totalBottles = selected.length
  const totalMl = useMemo(() => selected.reduce((sum, entry) => sum + parseMl(entry.size), 0), [selected])
  const totals = useMemo(
    () => (activePkg ? computeGiftSetPrice(activePkg, selected) : { sumPrice: 0, sumMrp: 0, total: 0 }),
    [activePkg, selected],
  )

  const handleAddBottle = (product, vol) => {
    if (!activePkg) return
    if (totalBottles >= activePkg.maxBottles) {
      toast({
        title: `Box is full (${activePkg.maxBottles} / ${activePkg.maxBottles})`,
        description: 'Remove an item from the progress bar to swap it.',
        tone: 'error',
      })
      return
    }
    const volMl = parseMl(vol.size)
    if (activePkg.maxTotalMl != null && totalMl + volMl > Number(activePkg.maxTotalMl)) {
      toast({
        title: `Exceeds ${activePkg.maxTotalMl}ml box capacity`,
        description: `Adding ${vol.size} would bring the box to ${totalMl + volMl}ml.`,
        tone: 'error',
      })
      return
    }
    if (activePkg.maxTotalPrice != null && totals.sumPrice + Number(vol.price) > Number(activePkg.maxTotalPrice)) {
      toast({
        title: `Exceeds ${formatPrice(activePkg.maxTotalPrice)} box budget`,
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

  const boxIsFull = activePkg ? totalBottles >= activePkg.maxBottles : false
  const exactRequired = activePkg && activePkg.minBottles === activePkg.maxBottles
  const remainingNeeded = activePkg ? Math.max(0, activePkg.minBottles - totalBottles) : 0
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
      title: 'Custom Combo added to bag',
      description: `${activePkg.name} · ${totalBottles} bottles`,
    })
    exitFormat()
    openCartDrawer()
  }

  if (loading || packages.length === 0) return null

  // ── STEP 1: Choose Box Format (clean ProductCard-style grid) ────────────────
  if (!activePkg) {
    return (
      <section className={cn('shell pt-8 pb-10', className)}>
        <div className="grid grid-cols-2 items-stretch gap-3.5 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
          {packages.map((pkg, index) => (
            <article
              key={pkg.id}
              onClick={() => enterFormat(pkg)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  enterFormat(pkg)
                }
              }}
              className="product-card product-card-grid group relative flex h-full w-full cursor-pointer flex-col rounded-xl border border-[#EFE3CF] bg-gradient-to-b from-white via-[#FFFDF9] to-[#FDF6EB]/90 p-3 shadow-card hover:-translate-y-1.5 hover:border-brand-gold/70 hover:shadow-[0_18px_38px_-12px_rgba(200,155,60,0.26)]"
            >
              <div className="product-card-stage relative overflow-hidden rounded-lg border border-[#F3E9D8] bg-gradient-to-br from-[#FFFDF9] via-[#FDF4F6] to-[#FBF1E1]">
                <div className="aspect-square w-full overflow-hidden">
                  <img
                    src={pkg.image || '/pillar-combos.jpg'}
                    alt={pkg.name}
                    loading={index < 10 ? 'eager' : 'lazy'}
                    decoding="async"
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                  />
                </div>

                <div className="pointer-events-none absolute left-2.5 top-2.5 z-20">
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#3E6B48] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white shadow-sm">
                    {pkg.badge || 'GIFT BOX'}
                  </span>
                </div>

                <span className="product-card-discount pointer-events-none absolute bottom-2.5 left-2.5 z-20 rounded-full border border-brand-gold/45 bg-gradient-to-r from-[#FFFDF9] to-[#FBF0DA] px-2.5 py-0.5 text-[11px] font-semibold tracking-tight text-brand-charcoal shadow-sm">
                  {pkg.minBottles === pkg.maxBottles
                    ? `${pkg.minBottles} Bottles`
                    : `${pkg.minBottles}–${pkg.maxBottles} Bottles`}
                </span>
              </div>

              <div className="flex flex-1 flex-col pt-3 text-left">
                <h3 className="truncate font-manrope text-[15px] font-semibold leading-snug text-brand-charcoal sm:text-[15.5px] decoration-1 underline-offset-4 group-hover:underline">
                  {pkg.name}
                </h3>

                <div className="mt-1 flex flex-wrap items-baseline gap-2">
                  <span className="font-inter text-[15px] font-semibold text-brand-charcoal sm:text-[15.5px]">
                    {pkg.pricingMode === 'fixed' ? formatPrice(pkg.boxPrice) : packagePriceLabel(pkg)}
                  </span>
                </div>

                <div className="mt-auto flex items-end justify-between gap-2 pt-2">
                  <p className="truncate text-[11px] font-medium text-brand-goldDark">
                    {pkg.boxMode === 'fixed'
                      ? `${(pkg.fixedItems || []).length} Fixed Scents`
                      : [
                          pkg.maxTotalMl != null ? `Max ${pkg.maxTotalMl}ml` : null,
                          pkg.maxTotalPrice != null ? `Up to ${formatPrice(pkg.maxTotalPrice)}` : null,
                        ]
                          .filter(Boolean)
                          .join(' · ') || 'Customize Box'}
                  </p>
                  <span
                    className={cn(
                      'shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider',
                      pkg.boxMode === 'fixed'
                        ? 'bg-brand-charcoal text-brand-gold'
                        : 'border border-brand-gold/50 bg-[#FFF8EA] text-brand-goldDark',
                    )}
                  >
                    {pkg.boxMode === 'fixed' ? 'Fixed' : 'Custom'}
                  </span>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>
    )
  }

  // ── STEP 2A: Fixed Box Contents View (Summary + 6-col Product Cards) ──────
  if (activePkg.boxMode === 'fixed') {
    const fixedItems = Array.isArray(activePkg.fixedItems) ? activePkg.fixedItems : []
    const fixedTotalMl = fixedItems.reduce((sum, entry) => sum + parseMl(entry.size) * (entry.qty || 1), 0)
    const fixedSumMrp = fixedItems.reduce(
      (sum, entry) => sum + Number(entry.mrp || entry.price || 0) * (entry.qty || 1),
      0,
    )
    const fixedPrice = Math.max(0, Number(activePkg.boxPrice) || 0)

    const handleAddFixedBox = () => {
      addGiftSet(activePkg, fixedItems, { totalMl: fixedTotalMl, note: note.trim() })
      toast({
        title: 'Fixed Gift Box added to bag',
        description: `${activePkg.name} · ${fixedItems.length} bottles`,
      })
      exitFormat()
      openCartDrawer()
    }

    return (
      <section className={cn('shell pt-6 pb-12', className)}>
        <div className="mb-5">
          <button
            type="button"
            onClick={exitFormat}
            className="inline-flex items-center gap-1.5 text-label-sm font-bold uppercase tracking-wider text-brand-goldDark hover:text-brand-charcoal"
          >
            <Icon name="chevron-left" className="h-4 w-4" />
            All Gift Boxes
          </button>
        </div>

        {/* Top Box Summary Card */}
        <div className="mb-8 grid gap-6 rounded-2xl border border-[#EFE3CF] bg-gradient-to-b from-white via-[#FFFDF9] to-[#FDF6EB] p-5 shadow-card lg:grid-cols-[260px_1fr] lg:items-center">
          <div className="overflow-hidden rounded-xl border border-[#F3E9D8] bg-white p-2">
            <div className="aspect-square overflow-hidden rounded-lg bg-brand-cream">
              <img
                src={activePkg.image || '/pillar-combos.jpg'}
                alt={activePkg.name}
                className="h-full w-full object-cover"
              />
            </div>
          </div>

          <div className="flex flex-col">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-brand-charcoal px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-brand-gold">
                Fixed
              </span>
              {activePkg.badge && (
                <span className="rounded-full bg-[#3E6B48] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                  {activePkg.badge}
                </span>
              )}
              <span className="rounded-full border border-brand-border bg-white px-2.5 py-0.5 text-[11px] font-medium text-brand-charcoal">
                {fixedItems.length} Bottles{fixedTotalMl > 0 ? ` · ${fixedTotalMl}ml` : ''}
              </span>
            </div>

            <h2 className="mt-2 font-serif text-headline-md font-semibold text-brand-charcoal">
              {activePkg.name}
            </h2>

            <div className="mt-1.5 flex items-baseline gap-2.5">
              {fixedSumMrp > fixedPrice && (
                <span className="text-base text-[#C81E1E] line-through">{formatPrice(fixedSumMrp)}</span>
              )}
              <span className="font-inter text-2xl font-semibold text-brand-charcoal">
                {formatPrice(fixedPrice)}
              </span>
            </div>

            {activePkg.description && (
              <p className="mt-2 max-w-2xl text-body-sm leading-relaxed text-brand-muted">{activePkg.description}</p>
            )}
            {activePkg.terms && <p className="mt-1.5 text-xs text-brand-muted">{activePkg.terms}</p>}

            <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
              <input
                type="text"
                maxLength={180}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Gift card note (optional)…"
                className="w-full sm:max-w-sm rounded-lg border border-brand-border bg-white px-3.5 py-2.5 text-body-sm text-brand-charcoal outline-none focus:border-brand-gold"
              />
              <Button variant="primary" className="shrink-0" onClick={handleAddFixedBox}>
                <Icon name="bag" className="h-4 w-4" />
                Add Fixed Gift Box · {formatPrice(fixedPrice)}
              </Button>
            </div>
          </div>
        </div>

        {/* Included Fragrances — 6-in-a-Row Product Cards */}
        <div>
          <p className="mb-4 text-xs font-bold uppercase tracking-wider text-brand-goldDark">
            Included in this box ({fixedItems.length} bottles{fixedTotalMl > 0 ? ` · ${fixedTotalMl}ml` : ''})
          </p>

          <div className="grid grid-cols-2 items-stretch gap-3.5 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
            {fixedItems.map((entry, idx) => {
              const liveProduct = products.find(
                (p) => p.id === entry.productId || (entry.slug && p.slug === entry.slug),
              )
              const cardImg = liveProduct
                ? productImage(liveProduct, { width: 520 })
                : entry.image
                  ? { src: entry.image }
                  : null
              const cardTier = liveProduct?.tier
              return (
                <article
                  key={`${entry.productId}-${idx}`}
                  className="product-card product-card-grid group relative flex h-full w-full flex-col rounded-xl border border-[#EFE3CF] bg-gradient-to-b from-white via-[#FFFDF9] to-[#FDF6EB]/90 p-3 shadow-card hover:-translate-y-1.5 hover:border-brand-gold/70 hover:shadow-[0_18px_38px_-12px_rgba(200,155,60,0.26)]"
                >
                  <div className="product-card-stage relative overflow-hidden rounded-lg border border-[#F3E9D8] bg-gradient-to-br from-[#FFFDF9] via-[#FDF4F6] to-[#FBF1E1]">
                    <FlaconStage
                      tier={cardTier}
                      seed={entry.slug || entry.name}
                      label={entry.name}
                      image={cardImg}
                      eager={idx < 12}
                      aspect="square"
                      frameless
                    />

                    {cardTier && (
                      <div className="pointer-events-none absolute left-2.5 top-2.5 z-20">
                        <TierBadge tier={cardTier} size="sm" />
                      </div>
                    )}

                    <span className="product-card-discount pointer-events-none absolute bottom-2.5 left-2.5 z-20 rounded-full border border-brand-gold/45 bg-gradient-to-r from-[#FFFDF9] to-[#FBF0DA] px-2.5 py-0.5 text-[11px] font-semibold tracking-tight text-brand-charcoal shadow-sm">
                      {entry.size}
                    </span>
                  </div>

                  <div className="flex flex-1 flex-col pt-3 text-left">
                    <h3 className="truncate font-manrope text-[15px] font-semibold leading-snug text-brand-charcoal sm:text-[15.5px]">
                      {entry.name}
                    </h3>

                    <div className="mt-1 flex flex-wrap items-baseline gap-2">
                      {Number(entry.price) > 0 && (
                        <span className="font-inter text-[12.5px] font-normal text-brand-muted line-through">
                          {formatPrice(entry.price)}
                        </span>
                      )}
                      <span className="font-inter text-[13px] font-semibold text-emerald-700">Included</span>
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        </div>
      </section>
    )
  }

  // ── STEP 2: Compact Progress Bar + 6-in-a-Row Shop Grid ───────────────────
  const bottlePct = Math.min(100, Math.round((totalBottles / activePkg.maxBottles) * 100))
  const mlPct = activePkg.maxTotalMl ? Math.min(100, Math.round((totalMl / Number(activePkg.maxTotalMl)) * 100)) : 0
  const budgetPct = activePkg.maxTotalPrice ? Math.min(100, Math.round((totals.sumPrice / Number(activePkg.maxTotalPrice)) * 100)) : 0

  return (
    <section className={cn('shell pt-6 pb-12', className)}>
      {/* Top format header */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <button
            type="button"
            onClick={exitFormat}
            className="inline-flex items-center gap-1.5 text-label-sm font-bold uppercase tracking-wider text-brand-goldDark hover:text-brand-charcoal"
          >
            <Icon name="chevron-left" className="h-4 w-4" />
            All Box Formats
          </button>
          <h2 className="mt-1 font-serif text-headline-md font-semibold text-brand-charcoal">
            {activePkg.name}
          </h2>
          <p className="mt-0.5 text-body-sm text-brand-muted">
            {packagePriceLabel(activePkg)} ·{' '}
            {exactRequired
              ? `Must select exactly ${activePkg.maxBottles} bottles`
              : `Select ${activePkg.minBottles}–${activePkg.maxBottles} bottles`}
            {activePkg.terms ? ` · ${activePkg.terms}` : ''}
          </p>
        </div>
      </div>

      {/* Compact Sticky Progress Bar */}
      <div className="sticky top-[76px] z-30 mb-6 rounded-2xl border border-[#EFE3CF] bg-[#FFFDF9]/95 p-4 shadow-card backdrop-blur-sm">
        <div className="grid gap-4 lg:grid-cols-[1fr_auto] lg:items-center">
          {/* Progress Meters */}
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <div className="flex items-center justify-between text-xs font-semibold text-brand-charcoal">
                <span>Bottles</span>
                <span>
                  {totalBottles} / {activePkg.maxBottles}
                  {!exactRequired ? ` (min ${activePkg.minBottles})` : ''}
                </span>
              </div>
              <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-neutral-200">
                <div
                  className={cn('h-full rounded-full transition-all duration-300', canCheckout ? 'bg-emerald-600' : 'bg-brand-charcoal')}
                  style={{ width: `${bottlePct}%` }}
                />
              </div>
            </div>

            {activePkg.maxTotalMl != null && (
              <div>
                <div className="flex items-center justify-between text-xs font-semibold text-brand-charcoal">
                  <span>Capacity</span>
                  <span>{totalMl}ml / {activePkg.maxTotalMl}ml</span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-neutral-200">
                  <div
                    className="h-full rounded-full bg-brand-goldDark transition-all duration-300"
                    style={{ width: `${mlPct}%` }}
                  />
                </div>
              </div>
            )}

            {activePkg.maxTotalPrice != null && (
              <div>
                <div className="flex items-center justify-between text-xs font-semibold text-brand-charcoal">
                  <span>Budget</span>
                  <span>{formatPrice(totals.sumPrice)} / {formatPrice(activePkg.maxTotalPrice)}</span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-neutral-200">
                  <div
                    className="h-full rounded-full bg-brand-gold transition-all duration-300"
                    style={{ width: `${budgetPct}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Note + Total + CTA */}
          <div className="flex flex-wrap items-center gap-3">
            <input
              type="text"
              maxLength={180}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Gift card note (optional)…"
              className="w-full sm:w-52 rounded-lg border border-brand-border bg-white px-3 py-2 text-xs text-brand-charcoal outline-none focus:border-brand-gold"
            />

            <div className="flex items-baseline gap-1.5">
              {totals.sumMrp > totals.total && (
                <span className="text-xs text-[#C81E1E] line-through">{formatPrice(totals.sumMrp)}</span>
              )}
              <span className="font-inter text-lg font-semibold text-brand-charcoal">
                {formatPrice(totals.total)}
              </span>
            </div>

            <Button variant="primary" size="sm" disabled={!canCheckout} onClick={handleAddToBag}>
              <Icon name="bag" className="h-4 w-4" />
              {canCheckout
                ? 'Add Combo Box'
                : `Pick ${remainingNeeded} more`}
            </Button>
          </div>
        </div>

        {/* Selected items chips */}
        {selected.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-brand-border/60 pt-2.5">
            {selected.map((entry, idx) => (
              <span
                key={entry.key}
                className="inline-flex items-center gap-1.5 rounded-full border border-brand-border bg-white px-2.5 py-1 text-[11px] font-medium text-brand-charcoal shadow-xs"
              >
                <span className="font-semibold">{idx + 1}.</span>
                <span className="max-w-[140px] truncate">{entry.name}</span>
                <span className="text-brand-muted">({entry.size})</span>
                <button
                  type="button"
                  onClick={() => handleRemoveBottle(entry.key)}
                  aria-label={`Remove ${entry.name}`}
                  className="ml-0.5 rounded-full p-0.5 text-brand-muted hover:bg-brand-cream hover:text-[#C81E1E]"
                >
                  <Icon name="close" className="h-3 w-3" />
                </button>
              </span>
            ))}
            <button
              type="button"
              onClick={() => setSelected([])}
              className="ml-auto text-[11px] font-semibold text-brand-muted hover:text-[#C81E1E]"
            >
              Clear all
            </button>
          </div>
        )}
      </div>

      {/* Filter & Search Bar */}
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search available perfumes or attars…"
          className="w-full sm:max-w-xs rounded-full border border-brand-border bg-white px-4 py-2 text-body-sm text-brand-charcoal outline-none focus:border-brand-gold"
        />

        {availableTiers.length > 2 && (
          <div className="flex flex-wrap gap-1.5">
            {availableTiers.map((tier) => (
              <button
                key={tier}
                type="button"
                onClick={() => setTierFilter(tier)}
                className={cn(
                  'rounded-full border px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-wide transition',
                  tierFilter === tier
                    ? 'border-brand-charcoal bg-brand-charcoal text-white'
                    : 'border-brand-border bg-white text-brand-muted hover:border-brand-gold hover:text-brand-charcoal',
                )}
              >
                {tier}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* 6-in-a-Row Shop Style Product Grid */}
      {eligibleOptions.length === 0 ? (
        <p className="py-12 text-center text-body-sm text-brand-muted">
          No in-stock fragrances match this box&apos;s guidelines or your search.
        </p>
      ) : (
        <div className="grid grid-cols-2 items-stretch gap-3.5 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
          {eligibleOptions.map(({ product, validVolumes }, index) => {
            const countInBox = selected.filter((s) => s.productId === product.id).length
            return (
              <article
                key={product.id}
                className={cn(
                  'product-card-grid group relative flex h-full w-full flex-col rounded-xl border bg-gradient-to-b from-white via-[#FFFDF9] to-[#FDF6EB]/90 p-3 shadow-card transition hover:-translate-y-1 hover:border-brand-gold/70',
                  countInBox > 0 ? 'border-brand-charcoal ring-1 ring-brand-charcoal/20' : 'border-[#EFE3CF]',
                )}
              >
                <div className="relative overflow-hidden rounded-lg border border-[#F3E9D8] bg-gradient-to-br from-[#FFFDF9] via-[#FDF4F6] to-[#FBF1E1]">
                  <FlaconStage
                    tier={product.tier}
                    seed={product.slug}
                    label={product.name}
                    sublabel={product.concentration}
                    image={productImage(product, { width: 520 })}
                    eager={index < 12}
                    aspect="square"
                    frameless
                  />

                  {product.tier && (
                    <div className="pointer-events-none absolute left-2 top-2 z-20">
                      <TierBadge tier={product.tier} size="sm" />
                    </div>
                  )}

                  {countInBox > 0 && (
                    <span className="pointer-events-none absolute right-2 top-2 z-20 rounded-full bg-brand-charcoal px-2 py-0.5 text-[10px] font-bold text-white shadow-sm">
                      {countInBox} in box
                    </span>
                  )}
                </div>

                <div className="flex flex-1 flex-col pt-3 text-left">
                  <h3 className="truncate font-manrope text-[14px] font-semibold leading-snug text-brand-charcoal">
                    {product.name}
                  </h3>
                  <p className="mt-0.5 truncate text-[11px] text-brand-muted">
                    {product.brand || product.family}
                  </p>

                  <div className="mt-auto flex flex-wrap gap-1.5 pt-2.5">
                    {validVolumes.map((vol) => (
                      <button
                        key={vol.size}
                        type="button"
                        onClick={() => handleAddBottle(product, vol)}
                        disabled={boxIsFull}
                        className={cn(
                          'rounded-full border px-2.5 py-1 text-[11px] font-semibold transition',
                          boxIsFull
                            ? 'cursor-not-allowed border-brand-border text-brand-muted opacity-45'
                            : 'border-brand-charcoal/25 bg-white text-brand-charcoal hover:border-brand-charcoal hover:bg-brand-charcoal hover:text-white',
                        )}
                      >
                        + {vol.size} · {formatPrice(vol.price)}
                      </button>
                    ))}
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </section>
  )
}

export default GiftSetBuilder
