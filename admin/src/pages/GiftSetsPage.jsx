import { useEffect, useMemo, useState } from 'react'
import api from '@/lib/api'
import cn from '@/lib/cn'
import { Button } from '@/components/ui/Button'
import { Input, Select, Textarea, Checkbox } from '@/components/ui/Form'
import { Modal } from '@/components/ui/Modal'
import { Icon } from '@/components/ui/Icon'
import { ImageUploader } from '@/components/media/ImageUploader'
import { formatPrice } from '@/lib/format'
import { useUiStore } from '@/store/uiStore'
import { useAdminStore } from '@/store/adminStore'

const BADGE_OPTIONS = [
  { value: '', label: 'None' },
  { value: 'Most Popular', label: 'Most Popular' },
  { value: 'Best Value', label: 'Best Value' },
  { value: 'Gift Ready', label: 'Gift Ready' },
  { value: 'Limited Edition', label: 'Limited Edition' },
  { value: 'New', label: 'New' },
  { value: 'Bestseller', label: 'Bestseller' },
  { value: 'Luxury Box', label: 'Luxury Box' },
]

const SIZE_PRESETS = ['3ml', '6ml', '10ml', '12ml', '15ml', '20ml', '30ml', '50ml', '100ml']
const TIER_OPTIONS = ['Original', 'Inspired', 'Mixed', 'Attar', 'Bakhoor', 'Car Perfume']

const BLANK_FORM = {
  boxMode: 'custom',
  name: '',
  badge: '',
  description: '',
  image: '',
  fixedItems: [],
  pricingMode: 'sum',
  boxPrice: '',
  boxFee: '',
  discountPercent: '',
  maxItemPrice: '',
  maxTotalPrice: '',
  minBottles: '6',
  maxBottles: '6',
  allowRange: false,
  allowedSizes: [],
  customSizes: '',
  maxTotalMl: '',
  allowedTiers: [],
  terms: '',
  active: true,
  sortOrder: '0',
}

function toForm(item) {
  const sizes = Array.isArray(item.allowedSizes) ? item.allowedSizes : []
  const presetSet = new Set(SIZE_PRESETS.map((s) => s.toLowerCase()))
  const custom = sizes.filter((s) => !presetSet.has(s.toLowerCase()))
  return {
    boxMode: item.boxMode === 'fixed' ? 'fixed' : 'custom',
    name: item.name || '',
    badge: item.badge || '',
    description: item.description || '',
    image: item.image || '',
    fixedItems: Array.isArray(item.fixedItems) ? item.fixedItems : [],
    pricingMode: item.pricingMode || 'fixed',
    boxPrice: item.boxPrice != null ? String(item.boxPrice) : '',
    boxFee: item.boxFee != null ? String(item.boxFee) : '',
    discountPercent: item.discountPercent != null ? String(item.discountPercent) : '',
    maxItemPrice: item.maxItemPrice != null ? String(item.maxItemPrice) : '',
    maxTotalPrice: item.maxTotalPrice != null ? String(item.maxTotalPrice) : '',
    minBottles: String(item.minBottles ?? 6),
    maxBottles: String(item.maxBottles ?? 6),
    allowRange: Number(item.minBottles ?? 6) !== Number(item.maxBottles ?? 6),
    allowedSizes: sizes.filter((s) => presetSet.has(s.toLowerCase())),
    customSizes: custom.join(', '),
    maxTotalMl: item.maxTotalMl != null ? String(item.maxTotalMl) : '',
    allowedTiers: Array.isArray(item.allowedTiers) ? item.allowedTiers : [],
    terms: item.terms || '',
    active: Boolean(item.active),
    sortOrder: String(item.sortOrder ?? 0),
  }
}

export default function GiftSetsPage() {
  const toast = useUiStore((s) => s.pushToast)
  const adminProducts = useAdminStore((s) => s.products)
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(BLANK_FORM)
  const [fixedSearch, setFixedSearch] = useState('')
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  const filteredFixedProducts = useMemo(() => {
    const q = fixedSearch.trim().toLowerCase()
    return adminProducts
      .filter((p) => p && p.status === 'Active')
      .filter((p) => !q || `${p.name} ${p.brand} ${p.tier}`.toLowerCase().includes(q))
      .slice(0, 30)
  }, [adminProducts, fixedSearch])

  const addFixedItem = (product, vol) => {
    setForm((cur) => ({
      ...cur,
      fixedItems: [
        ...(cur.fixedItems || []),
        {
          key: `${product.id}:${vol.size}:${Date.now()}:${Math.random()}`,
          productId: product.id,
          name: product.name,
          slug: product.slug || '',
          size: vol.size,
          price: Number(vol.price) || 0,
          mrp: Number(vol.mrp || vol.price) || 0,
          image: product.images?.[0]?.url || product.images?.[0]?.secureUrl || '',
          qty: 1,
        },
      ],
    }))
  }

  const removeFixedItem = (idx) => {
    setForm((cur) => ({
      ...cur,
      fixedItems: (cur.fixedItems || []).filter((_, i) => i !== idx),
    }))
  }

  const load = async () => {
    setLoading(true)
    try {
      const res = await api.get('/admin/gift-sets')
      setItems(Array.isArray(res?.giftSets) ? res.giftSets : [])
    } catch (err) {
      toast({ title: 'Could not load gift sets', description: err.message, tone: 'error' })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const openCreate = () => {
    setEditing(null)
    setForm(BLANK_FORM)
    setFixedSearch('')
    setFormError('')
    setModalOpen(true)
  }

  const openEdit = (item) => {
    setEditing(item)
    setForm(toForm(item))
    setFixedSearch('')
    setFormError('')
    setModalOpen(true)
  }

  const toggleArr = (key, value) => {
    setForm((cur) => {
      const list = cur[key] || []
      return {
        ...cur,
        [key]: list.includes(value) ? list.filter((v) => v !== value) : [...list, value],
      }
    })
  }

  const handleSave = async (e) => {
    e.preventDefault()
    const trimmedName = form.name.trim()
    if (!trimmedName) {
      setFormError('Package name is required.')
      toast({ title: 'Package name is required', tone: 'error' })
      return
    }
    const duplicate = items.some(
      (row) => row.id !== editing?.id && String(row.name ?? '').trim().toLowerCase() === trimmedName.toLowerCase(),
    )
    if (duplicate) {
      const msg = `A custom box named "${trimmedName}" already exists. Please use a different name.`
      setFormError(msg)
      toast({ title: 'Duplicate box name', description: msg, tone: 'error' })
      return
    }
    const isFixedMode = form.boxMode === 'fixed'
    if (isFixedMode && (!form.fixedItems || form.fixedItems.length === 0)) {
      const msg = 'Please select at least 1 fragrance for a Fixed Mode box.'
      setFormError(msg)
      toast({ title: 'No fragrances selected', description: msg, tone: 'error' })
      return
    }
    if (isFixedMode && (form.boxPrice === '' || Number(form.boxPrice) < 0)) {
      const msg = 'Please enter a valid Fixed Package Price.'
      setFormError(msg)
      toast({ title: 'Fixed price required', description: msg, tone: 'error' })
      return
    }

    const minB = isFixedMode ? form.fixedItems.length : Math.max(1, Math.floor(Number(form.minBottles) || 1))
    const maxB = isFixedMode
      ? form.fixedItems.length
      : form.allowRange
        ? Math.max(minB, Math.floor(Number(form.maxBottles) || minB))
        : minB
    const extraSizes = form.customSizes
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
    const allowedSizes = [...new Set([...(form.allowedSizes || []), ...extraSizes])]

    const payload = {
      boxMode: form.boxMode,
      name: form.name.trim(),
      badge: form.badge.trim(),
      description: form.description.trim(),
      image: form.image.trim(),
      fixedItems: isFixedMode
        ? form.fixedItems.map((entry) => ({
            productId: entry.productId,
            name: entry.name,
            slug: entry.slug || '',
            size: entry.size,
            price: Number(entry.price) || 0,
            mrp: Number(entry.mrp) || Number(entry.price) || 0,
            image: entry.image || '',
            qty: entry.qty || 1,
          }))
        : [],
      pricingMode: isFixedMode ? 'fixed' : form.pricingMode,
      boxPrice: Number(form.boxPrice) || 0,
      boxFee: Number(form.boxFee) || 0,
      discountPercent: Math.min(100, Math.max(0, Number(form.discountPercent) || 0)),
      maxItemPrice: isFixedMode || form.maxItemPrice === '' ? null : Number(form.maxItemPrice),
      maxTotalPrice: isFixedMode || form.maxTotalPrice === '' ? null : Number(form.maxTotalPrice),
      minBottles: minB,
      maxBottles: maxB,
      allowedSizes: isFixedMode ? [] : allowedSizes,
      maxTotalMl: isFixedMode || form.maxTotalMl === '' ? null : Number(form.maxTotalMl),
      allowedTiers: isFixedMode ? [] : form.allowedTiers || [],
      terms: form.terms.trim(),
      active: Boolean(form.active),
      sortOrder: Math.floor(Number(form.sortOrder) || 0),
    }

    setFormError('')
    setSaving(true)
    try {
      if (editing) {
        await api.patch(`/admin/gift-sets/${editing.id}`, payload)
        toast({ title: 'Gift set updated', description: payload.name })
      } else {
        await api.post('/admin/gift-sets', payload)
        toast({ title: 'Gift set created', description: payload.name })
      }
      setModalOpen(false)
      await load()
    } catch (err) {
      const msg = err?.message || 'Could not save package. Make sure the backend server is updated and running.'
      setFormError(msg)
      toast({ title: 'Save failed', description: msg, tone: 'error' })
    } finally {
      setSaving(false)
    }
  }

  const handleToggleActive = async (item) => {
    try {
      await api.patch(`/admin/gift-sets/${item.id}`, { active: !item.active })
      setItems((prev) => prev.map((row) => (row.id === item.id ? { ...row, active: !item.active } : row)))
      toast({ title: item.active ? 'Gift set hidden' : 'Gift set activated', description: item.name })
    } catch (err) {
      toast({ title: 'Update failed', description: err.message, tone: 'error' })
    }
  }

  const handleDelete = async (item) => {
    if (!window.confirm(`Delete gift set package "${item.name}"?`)) return
    try {
      await api.delete(`/admin/gift-sets/${item.id}`)
      setItems((prev) => prev.filter((row) => row.id !== item.id))
      toast({ title: 'Gift set deleted', description: item.name })
    } catch (err) {
      toast({ title: 'Delete failed', description: err.message, tone: 'error' })
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-headline-md font-semibold text-ink">Custom Combo Box Setup</h1>
          <p className="mt-1 text-body-sm text-ink-muted">
            Set box boundaries only — max bottles, total ml capacity, allowed sizes, and budget limit. Customers build their own combo from your live in-stock perfumes &amp; attars.
          </p>
        </div>
        <Button variant="gold" onClick={openCreate}>
          <Icon name="plus" className="h-4 w-4" />
          New Combo Box Rule
        </Button>
      </div>

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-48 animate-pulse rounded-xl border border-outline-variant bg-brand-paper" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-outline-variant bg-brand-paper p-12 text-center">
          <Icon name="gift" className="mx-auto h-9 w-9 text-brand-goldDark/70" />
          <p className="mt-3 font-serif text-headline-sm font-semibold text-ink">No Gift Set Packages Yet</p>
          <p className="mt-1 text-body-sm text-ink-muted">
            Add your first customizable box (e.g. &ldquo;Pick any 3 bottles up to 30ml total for ₹999&rdquo;).
          </p>
          <div className="mt-5">
            <Button variant="gold" onClick={openCreate}>
              <Icon name="plus" className="h-4 w-4" />
              Create Gift Set Package
            </Button>
          </div>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((item) => (
            <div
              key={item.id}
              className="flex flex-col rounded-xl border border-outline-variant bg-brand-paper p-5 shadow-card"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="truncate font-serif text-lg font-semibold text-ink">{item.name}</h2>
                    <span
                      className={cn(
                        'rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider',
                        item.boxMode === 'fixed'
                          ? 'bg-shell-obsidian text-brand-gold'
                          : 'border border-brand-gold/50 bg-[#FFF8EA] text-brand-goldDark',
                      )}
                    >
                      {item.boxMode === 'fixed' ? 'Fixed' : 'Custom'}
                    </span>
                    {item.badge && (
                      <span className="rounded-full bg-brand-gold/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-brand-goldInk">
                        {item.badge}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-body-sm font-semibold text-brand-goldDark">
                    {item.pricingMode === 'fixed'
                      ? `Fixed ${formatPrice(item.boxPrice)}`
                      : `Sum of bottles${item.discountPercent > 0 ? ` · ${item.discountPercent}% off` : ''}${item.boxFee > 0 ? ` + ${formatPrice(item.boxFee)} box` : ''}`}
                  </p>
                </div>
                <span
                  className={cn(
                    'shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider',
                    item.active ? 'bg-emerald-50 text-emerald-700' : 'bg-neutral-100 text-ink-muted',
                  )}
                >
                  {item.active ? 'Live' : 'Hidden'}
                </span>
              </div>

              {item.description && (
                <p className="mt-2 line-clamp-2 text-body-sm text-ink-muted">{item.description}</p>
              )}

              <div className="mt-4 flex flex-wrap gap-1.5 text-[11px] font-medium text-ink-variant">
                <span className="rounded-full border border-outline-variant bg-surface-low px-2.5 py-0.5">
                  {item.minBottles === item.maxBottles
                    ? `${item.minBottles} bottles`
                    : `${item.minBottles}–${item.maxBottles} bottles`}
                </span>
                {item.maxTotalMl != null && (
                  <span className="rounded-full border border-outline-variant bg-surface-low px-2.5 py-0.5">
                    Max {item.maxTotalMl}ml total
                  </span>
                )}
                {item.maxItemPrice != null && (
                  <span className="rounded-full border border-outline-variant bg-surface-low px-2.5 py-0.5">
                    Up to {formatPrice(item.maxItemPrice)}/bottle
                  </span>
                )}
                {item.maxTotalPrice != null && (
                  <span className="rounded-full border border-outline-variant bg-surface-low px-2.5 py-0.5">
                    Up to {formatPrice(item.maxTotalPrice)} value
                  </span>
                )}
                {item.allowedSizes?.length > 0 && (
                  <span className="rounded-full border border-outline-variant bg-surface-low px-2.5 py-0.5">
                    Sizes: {item.allowedSizes.join(', ')}
                  </span>
                )}
                {item.allowedTiers?.length > 0 && (
                  <span className="rounded-full border border-outline-variant bg-surface-low px-2.5 py-0.5">
                    {item.allowedTiers.join(', ')}
                  </span>
                )}
              </div>

              <div className="mt-auto flex items-center gap-2 border-t border-outline-variant/60 pt-4 mt-5">
                <Button variant="outline" size="sm" onClick={() => openEdit(item)}>
                  Edit
                </Button>
                <Button variant="outline" size="sm" onClick={() => handleToggleActive(item)}>
                  {item.active ? 'Hide' : 'Publish'}
                </Button>
                <button
                  type="button"
                  onClick={() => handleDelete(item)}
                  className="ml-auto rounded p-1.5 text-ink-muted transition hover:bg-error/10 hover:text-error"
                  title="Delete package"
                >
                  <Icon name="trash" className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit ${editing.name}` : 'Create Gift Set Package'}
        size="lg"
      >
        <form onSubmit={handleSave} className="space-y-5">
          {formError && (
            <div className="rounded-lg border border-error/40 bg-error/10 px-3.5 py-2.5 text-body-sm font-medium text-error">
              {formError}
            </div>
          )}

          {/* Box Mode Switcher at very top */}
          <div className="grid grid-cols-2 gap-3 rounded-xl border border-outline-variant/80 bg-surface-low/50 p-2">
            {[
              {
                id: 'custom',
                title: 'Custom Mode',
                subtitle: 'Customer picks perfumes/attars within box limits',
              },
              {
                id: 'fixed',
                title: 'Fixed Mode',
                subtitle: 'You pre-select exact fragrances & set fixed price',
              },
            ].map((opt) => {
              const active = form.boxMode === opt.id
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setForm((c) => ({ ...c, boxMode: opt.id }))}
                  className={cn(
                    'rounded-lg border px-3.5 py-2.5 text-left transition',
                    active
                      ? 'border-shell-obsidian bg-shell-obsidian text-white shadow-sm'
                      : 'border-transparent bg-white text-ink hover:border-brand-gold/60',
                  )}
                >
                  <p className={cn('text-body-sm font-bold', active ? 'text-brand-gold' : 'text-ink')}>
                    {opt.title}
                  </p>
                  <p className={cn('mt-0.5 text-[11px]', active ? 'text-white/80' : 'text-ink-muted')}>
                    {opt.subtitle}
                  </p>
                </button>
              )
            })}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Package name"
              required
              value={form.name}
              onChange={(e) => setForm((c) => ({ ...c, name: e.target.value }))}
              placeholder="e.g. Royal 3-Bottle Attar Box"
            />
            <Select
              label="Badge (optional)"
              value={BADGE_OPTIONS.some((b) => b.value === form.badge) ? form.badge : ''}
              onChange={(e) => setForm((c) => ({ ...c, badge: e.target.value }))}
              options={BADGE_OPTIONS}
            />
          </div>

          <Textarea
            label="Description"
            value={form.description}
            onChange={(e) => setForm((c) => ({ ...c, description: e.target.value }))}
            placeholder="Describe what's included (gift box, ribbon, card, bottle conditions)…"
            rows={2}
          />

          <div className="space-y-2.5">
            <p className="text-body-sm font-medium text-ink">Cover image (optional)</p>
            <ImageUploader
              max={1}
              ownerType="content"
              images={form.image ? [{ id: 'cover', url: form.image }] : []}
              onChange={(next) => setForm((c) => ({ ...c, image: next?.[0]?.url || '' }))}
            />
            <Input
              label="Or paste cover image URL"
              value={form.image}
              onChange={(e) => setForm((c) => ({ ...c, image: e.target.value }))}
              placeholder="https://res.cloudinary.com/..."
            />
          </div>

          {form.boxMode === 'fixed' ? (
            <div className="rounded-lg border border-outline-variant/70 bg-surface-low/40 p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-label-sm font-bold uppercase tracking-wider text-ink-muted">
                  Fixed Box Contents &amp; Price
                </p>
                <span className="text-xs font-semibold text-brand-goldDark">
                  {(form.fixedItems || []).length} selected · Combined MRP{' '}
                  {formatPrice((form.fixedItems || []).reduce((s, e) => s + (Number(e.price) || 0), 0))}
                </span>
              </div>

              <Input
                label="Fixed package price (₹)"
                type="number"
                min="0"
                required
                value={form.boxPrice}
                onChange={(e) => setForm((c) => ({ ...c, boxPrice: e.target.value }))}
                placeholder="e.g. 999"
              />

              {/* Selected fixed items */}
              {(form.fixedItems || []).length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-ink">Included in this box:</p>
                  <div className="flex flex-wrap gap-2">
                    {form.fixedItems.map((entry, idx) => (
                      <span
                        key={entry.key || `${entry.productId}-${idx}`}
                        className="inline-flex items-center gap-1.5 rounded-full border border-outline-variant bg-white px-3 py-1 text-xs font-medium text-ink"
                      >
                        <span className="font-semibold">{idx + 1}.</span>
                        <span>{entry.name}</span>
                        <span className="text-ink-muted">({entry.size})</span>
                        <button
                          type="button"
                          onClick={() => removeFixedItem(idx)}
                          className="ml-1 text-ink-muted hover:text-error"
                          title="Remove"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Search & add products */}
              <div className="space-y-2">
                <Input
                  label="Add fragrances from your stock"
                  value={fixedSearch}
                  onChange={(e) => setFixedSearch(e.target.value)}
                  placeholder="Search product name or brand…"
                />
                <div className="max-h-56 space-y-2 overflow-y-auto rounded-lg border border-outline-variant/60 bg-white p-2.5">
                  {filteredFixedProducts.map((p) => (
                    <div
                      key={p.id}
                      className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant/40 pb-2 last:border-b-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-body-sm font-semibold text-ink">{p.name}</p>
                        <p className="text-[11px] text-ink-muted">{p.brand} · {p.tier}</p>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {(p.volumes || []).map((vol) => (
                          <button
                            key={vol.size}
                            type="button"
                            onClick={() => addFixedItem(p, vol)}
                            className="rounded-full border border-outline-variant bg-surface-low px-2.5 py-0.5 text-[11px] font-semibold text-ink transition hover:border-shell-obsidian hover:bg-shell-obsidian hover:text-brand-gold"
                          >
                            + {vol.size} · {formatPrice(vol.price)}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <>
              <div className="rounded-lg border border-outline-variant/70 bg-surface-low/40 p-4 space-y-4">
                <p className="text-label-sm font-bold uppercase tracking-wider text-ink-muted">Pricing Rules</p>
                <div className="grid gap-4 sm:grid-cols-3">
                  <Select
                    label="Pricing mode"
                    value={form.pricingMode}
                    onChange={(e) => setForm((c) => ({ ...c, pricingMode: e.target.value }))}
                    options={[
                      { value: 'fixed', label: 'Fixed Box Price (₹)' },
                      { value: 'sum', label: 'Sum of Selected Bottles' },
                    ]}
                  />
                  {form.pricingMode === 'fixed' ? (
                    <Input
                      label="Fixed package price (₹)"
                      type="number"
                      min="0"
                      required
                      value={form.boxPrice}
                      onChange={(e) => setForm((c) => ({ ...c, boxPrice: e.target.value }))}
                      placeholder="999"
                    />
                  ) : (
                    <>
                      <Input
                        label="Bundle discount (%)"
                        type="number"
                        min="0"
                        max="100"
                        value={form.discountPercent}
                        onChange={(e) => setForm((c) => ({ ...c, discountPercent: e.target.value }))}
                        placeholder="10"
                      />
                      <Input
                        label="Gift box fee (₹)"
                        type="number"
                        min="0"
                        value={form.boxFee}
                        onChange={(e) => setForm((c) => ({ ...c, boxFee: e.target.value }))}
                        placeholder="0"
                      />
                    </>
                  )}
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Input
                    label="Max price per bottle (₹, optional)"
                    type="number"
                    min="0"
                    value={form.maxItemPrice}
                    onChange={(e) => setForm((c) => ({ ...c, maxItemPrice: e.target.value }))}
                    placeholder="Leave blank for no per-bottle limit"
                  />
                  <Input
                    label="Max total bottles value (₹, optional)"
                    type="number"
                    min="0"
                    value={form.maxTotalPrice}
                    onChange={(e) => setForm((c) => ({ ...c, maxTotalPrice: e.target.value }))}
                    placeholder="e.g. 1500"
                  />
                </div>
              </div>

              <div className="rounded-lg border border-outline-variant/70 bg-surface-low/40 p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-label-sm font-bold uppercase tracking-wider text-ink-muted">Box Slots &amp; Capacity Guidelines</p>
                  <Checkbox
                    checked={form.allowRange}
                    onChange={(e) =>
                      setForm((c) => ({
                        ...c,
                        allowRange: e.target.checked,
                        maxBottles: e.target.checked ? c.maxBottles : c.minBottles,
                      }))
                    }
                    label="Allow min–max bottle range"
                  />
                </div>
                <div className="grid gap-4 sm:grid-cols-3">
                  {form.allowRange ? (
                    <>
                      <Input
                        label="Min bottles"
                        type="number"
                        min="1"
                        max="20"
                        required
                        value={form.minBottles}
                        onChange={(e) => setForm((c) => ({ ...c, minBottles: e.target.value }))}
                      />
                      <Input
                        label="Max bottles"
                        type="number"
                        min="1"
                        max="20"
                        required
                        value={form.maxBottles}
                        onChange={(e) => setForm((c) => ({ ...c, maxBottles: e.target.value }))}
                      />
                    </>
                  ) : (
                    <div className="sm:col-span-2">
                      <Input
                        label="Exact bottles required in box (e.g. 6 = must pick 6, not 5 or 7)"
                        type="number"
                        min="1"
                        max="20"
                        required
                        value={form.minBottles}
                        onChange={(e) => setForm((c) => ({ ...c, minBottles: e.target.value, maxBottles: e.target.value }))}
                      />
                    </div>
                  )}
                  <Input
                    label="Total capacity (ml, optional)"
                    type="number"
                    min="1"
                    value={form.maxTotalMl}
                    onChange={(e) => setForm((c) => ({ ...c, maxTotalMl: e.target.value }))}
                    placeholder="e.g. 30"
                  />
                </div>

                <div>
                  <p className="text-body-sm font-medium text-ink">Applicable bottle sizes (leave none selected for any size)</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {SIZE_PRESETS.map((size) => {
                      const selected = form.allowedSizes.includes(size)
                      return (
                        <button
                          key={size}
                          type="button"
                          onClick={() => toggleArr('allowedSizes', size)}
                          className={cn(
                            'rounded-full border px-3 py-1 text-xs font-semibold transition',
                            selected
                              ? 'border-shell-obsidian bg-shell-obsidian text-brand-gold'
                              : 'border-outline-variant bg-white text-ink hover:border-brand-gold',
                          )}
                        >
                          {size}
                        </button>
                      )
                    })}
                  </div>
                  <div className="mt-2.5">
                    <Input
                      label="Custom sizes (comma-separated, optional)"
                      value={form.customSizes}
                      onChange={(e) => setForm((c) => ({ ...c, customSizes: e.target.value }))}
                      placeholder="e.g. 8ml, 25ml"
                    />
                  </div>
                </div>

                <div>
                  <p className="text-body-sm font-medium text-ink">Eligible product types (leave none selected for all)</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {TIER_OPTIONS.map((tier) => {
                      const selected = form.allowedTiers.includes(tier)
                      return (
                        <button
                          key={tier}
                          type="button"
                          onClick={() => toggleArr('allowedTiers', tier)}
                          className={cn(
                            'rounded-full border px-3 py-1 text-xs font-semibold transition',
                            selected
                              ? 'border-shell-obsidian bg-shell-obsidian text-brand-gold'
                              : 'border-outline-variant bg-white text-ink hover:border-brand-gold',
                          )}
                        >
                          {tier}
                        </button>
                      )
                    })}
                  </div>
                </div>
              </div>
            </>
          )}

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <Input
                label="Customer condition note (optional)"
                value={form.terms}
                onChange={(e) => setForm((c) => ({ ...c, terms: e.target.value }))}
                placeholder="e.g. Includes velvet box & custom gift card"
              />
            </div>
            <Input
              label="Sort order"
              type="number"
              value={form.sortOrder}
              onChange={(e) => setForm((c) => ({ ...c, sortOrder: e.target.value }))}
            />
          </div>

          <Checkbox
            checked={form.active}
            onChange={(e) => setForm((c) => ({ ...c, active: e.target.checked }))}
            label="Visible on storefront (/combos)"
          />

          <div className="flex justify-end gap-2.5 border-t border-outline-variant/60 pt-4">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="gold" loading={saving}>
              {editing ? 'Save Changes' : 'Create Package'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
