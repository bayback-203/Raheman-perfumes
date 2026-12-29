import { useEffect, useMemo, useState } from 'react'
import cn from '@/lib/cn'
import { formatPrice } from '@/lib/format'
import { Icon } from '@/components/ui/Icon'
import { Button } from '@/components/ui/Button'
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
 * Step 2: Enter that format and fill every required slot from live stock
 *         (neither fewer than minBottles nor more than maxBottles allowed).
 */
export function GiftSetBuilder({ onHasPackages, className = '' }) {
  const products = useCatalogueProducts()
  const addGiftSet = useCartStore((s) => s.addGiftSet)
  const openCartDrawer = useUiStore((s) => s.openCartDrawer)

  const [packages, setPackages] = useState([])
  const [loading, setLoading] = useState(true)
  const [activePkg, setActivePkg] = useState(null)
  const [selected, setSelected] = useState([])
  const [search, setSearch] = useState('')
  const [tierFilter, setTierFilter] = useState('All')
  const [note, setNote] = useState('')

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
    setActivePkg(pkg)
    setSelected([])
    setTierFilter('All')
    setSearch('')
    setNote('')
  }

  const exitFormat = () => {
    setActivePkg(null)
    setSelected([])
    setSearch('')
    setNote('')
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
        description: 'Remove an item first if you want to swap it.',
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

  // ── STEP 1: Choose Box Format ─────────────────────────────────────────────
  if (!activePkg) {
    return (
      <section className={cn('shell pt-8 pb-10', className)}>
        <div className="mb-6">
          <p className="text-label-sm font-bold uppercase tracking-[0.2em] text-brand-goldDark">
            Select Your Box Format
          </p>
          <h2 className="mt-1 font-serif text-headline-md font-semibold text-brand-charcoal">
            Create Your Own Combo
          </h2>
          <p className="mt-1 max-w-2xl text-body-sm text-brand-muted">
            Choose a gift box format below, enter it, and fill every slot with your choice of available perfumes or attars.
          </p>
        </div>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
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
                      ? `Exactly ${pkg.minBottles} bottles required`
                      : `${pkg.minBottles}–${pkg.maxBottles} bottles`}
                  </span>
                  {pkg.maxTotalMl != null && (
                    <span className="rounded-full border border-brand-border bg-white px-2.5 py-0.5">
                      Max {pkg.maxTotalMl}ml capacity
                    </span>
                  )}
                  {pkg.maxItemPrice != null && (
                    <span className="rounded-full border border-brand-border bg-white px-2.5 py-0.5">
                      Up to {formatPrice(pkg.maxItemPrice)}/bottle
                    </span>
                  )}
                  {pkg.maxTotalPrice != null && (
                    <span className="rounded-full border border-brand-border bg-white px-2.5 py-0.5">
                      Up to {formatPrice(pkg.maxTotalPrice)} total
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

                {pkg.terms && <p className="mt-3 text-[12px] text-brand-muted">{pkg.terms}</p>}

                <div className="mt-auto pt-5">
                  <Button variant="primary" className="w-full" onClick={() => enterFormat(pkg)}>
                    <Icon name="gift" className="h-4 w-4" />
                    Select Format &amp; Fill Box
                  </Button>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>
    )
  }

  // ── STEP 2: Entered Selected Box Format ───────────────────────────────────
  const bottleProgress = Math.min(100, Math.round((totalBottles / activePkg.maxBottles) * 100))

  return (
    <section className={cn('shell pt-8 pb-10', className)}>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-brand-border/70 pb-4">
        <div>
          <button
            type="button"
            onClick={exitFormat}
            className="inline-flex items-center gap-1.5 text-label-sm font-bold uppercase tracking-wider text-brand-goldDark hover:text-brand-charcoal"
          >
            <Icon name="chevron-left" className="h-4 w-4" />
            All Box Formats
          </button>
          <h2 className="mt-1.5 font-serif text-headline-md font-semibold text-brand-charcoal">
            {activePkg.name}
          </h2>
          <p className="mt-0.5 text-body-sm text-brand-muted">
            {packagePriceLabel(activePkg)} ·{' '}
            {exactRequired
              ? `Must select exactly ${activePkg.maxBottles} bottles (cannot leave slots empty or exceed ${activePkg.maxBottles})`
              : `Select ${activePkg.minBottles}–${activePkg.maxBottles} bottles`}
            {activePkg.terms ? ` · ${activePkg.terms}` : ''}
          </p>
        </div>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[1.35fr_0.9fr]">
        {/* Left: Eligible In-Stock Fragrances */}
        <div className="rounded-2xl border border-[#EFE3CF] bg-white p-4 sm:p-5 shadow-card">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search available perfumes or attars…"
              className="w-full sm:max-w-xs rounded-lg border border-brand-border bg-white px-3.5 py-2 text-body-sm text-brand-charcoal outline-none focus:border-brand-gold"
            />

            {availableTiers.length > 2 && (
              <div className="flex flex-wrap gap-1.5">
                {availableTiers.map((tier) => (
                  <button
                    key={tier}
                    type="button"
                    onClick={() => setTierFilter(tier)}
                    className={cn(
                      'rounded-full border px-3 py-1 text-[11px] font-semibold transition',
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

          <div className="mt-4 max-h-[540px] space-y-3 overflow-y-auto pr-1">
            {eligibleOptions.length === 0 ? (
              <p className="py-12 text-center text-body-sm text-brand-muted">
                No in-stock fragrances match this box&apos;s guidelines or your search.
              </p>
            ) : (
              eligibleOptions.map(({ product, validVolumes }) => (
                <div
                  key={product.id}
                  className="flex flex-col gap-3 rounded-xl border border-brand-border/80 bg-[#FFFDF9] p-3 sm:flex-row sm:items-center sm:justify-between"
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
                        disabled={boxIsFull}
                        className={cn(
                          'rounded-full border px-3 py-1.5 text-[11px] font-semibold transition',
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
              ))
            )}
          </div>
        </div>

        {/* Right: Sticky Box Slots & Guidelines */}
        <div className="lg:sticky lg:top-24 rounded-2xl border border-[#EFE3CF] bg-gradient-to-b from-white via-[#FFFDF9] to-[#FDF6EB] p-5 shadow-card">
          <div className="flex items-start justify-between gap-2 border-b border-brand-border/70 pb-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-brand-goldDark">Your Combo Box</p>
              <h3 className="font-serif text-xl font-semibold text-brand-charcoal">{activePkg.name}</h3>
            </div>
            {selected.length > 0 && (
              <button
                type="button"
                onClick={() => setSelected([])}
                className="text-[11px] font-semibold text-brand-muted hover:text-[#C81E1E]"
              >
                Clear all
              </button>
            )}
          </div>

          {/* Live Slot & Capacity Meters */}
          <div className="mt-3 space-y-2 border-b border-brand-border/70 pb-3">
            <div className="flex items-center justify-between text-body-sm font-semibold text-brand-charcoal">
              <span>Slots filled</span>
              <span>
                {totalBottles} / {activePkg.maxBottles}
                {exactRequired ? ' (exact required)' : ` (min ${activePkg.minBottles})`}
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-neutral-200">
              <div
                className={cn(
                  'h-full rounded-full transition-all duration-300',
                  canCheckout ? 'bg-emerald-600' : 'bg-brand-charcoal',
                )}
                style={{ width: `${bottleProgress}%` }}
              />
            </div>

            {activePkg.maxTotalMl != null && (
              <div className="flex items-center justify-between text-xs text-brand-muted">
                <span>Capacity used</span>
                <span className="font-semibold text-brand-charcoal">
                  {totalMl}ml / {activePkg.maxTotalMl}ml
                </span>
              </div>
            )}
            {activePkg.maxTotalPrice != null && (
              <div className="flex items-center justify-between text-xs text-brand-muted">
                <span>Budget used</span>
                <span className="font-semibold text-brand-charcoal">
                  {formatPrice(totals.sumPrice)} / {formatPrice(activePkg.maxTotalPrice)}
                </span>
              </div>
            )}
          </div>

          {/* Visual Box Slots */}
          <div className="mt-3 max-h-64 space-y-2 overflow-y-auto pr-1">
            {Array.from({ length: activePkg.maxBottles }).map((_, slotIdx) => {
              const entry = selected[slotIdx]
              if (!entry) {
                const isMandatorySlot = slotIdx < activePkg.minBottles
                return (
                  <div
                    key={`empty-${slotIdx}`}
                    className="flex items-center justify-between rounded-lg border border-dashed border-brand-border bg-white/60 px-3 py-2 text-xs text-brand-muted"
                  >
                    <span>Slot {slotIdx + 1} — Empty</span>
                    <span className="text-[10px] font-semibold uppercase tracking-wider">
                      {isMandatorySlot ? 'Required' : 'Optional'}
                    </span>
                  </div>
                )
              }
              return (
                <div
                  key={entry.key}
                  className="flex items-center justify-between gap-2 rounded-lg border border-brand-border bg-white px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="truncate text-body-sm font-semibold text-brand-charcoal">
                      {slotIdx + 1}. {entry.name}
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
              )
            })}
          </div>

          <div className="mt-4 border-t border-brand-border/70 pt-3">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-brand-muted">
              Gift card note (optional)
            </label>
            <input
              type="text"
              maxLength={180}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Write a message for the recipient…"
              className="mt-1.5 w-full rounded-lg border border-brand-border bg-white px-3 py-2 text-body-sm text-brand-charcoal outline-none focus:border-brand-gold"
            />

            <div className="mt-4 flex items-baseline justify-between">
              <span className="text-body-sm font-medium text-brand-muted">Combo Total</span>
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
                ? `Add Combo Box to Bag · ${formatPrice(totals.total)}`
                : `Select ${remainingNeeded} more item${remainingNeeded === 1 ? '' : 's'} to complete box`}
            </Button>
          </div>
        </div>
      </div>
    </section>
  )
}

export default GiftSetBuilder
