import { GiftSetPackage } from '../models/index.js'
import { slugify } from '../lib/format.js'
import { conflict, notFound } from '../middleware/error.js'
import { cache } from '../lib/cache.js'

/** Parse numeric ml from strings like "6ml", "10 ml", "100ML". Returns 0 if unparseable. */
export function parseMl(size = '') {
  const match = String(size).match(/(\d+(?:\.\d+)?)\s*ml/i)
  if (match) return Number(match[1]) || 0
  const fallback = parseFloat(String(size))
  return Number.isFinite(fallback) ? fallback : 0
}

export function serializeGiftSet(doc) {
  if (!doc) return null
  return {
    id: String(doc._id),
    name: doc.name,
    slug: doc.slug,
    badge: doc.badge || '',
    description: doc.description || '',
    image: doc.image || '',
    pricingMode: doc.pricingMode || 'fixed',
    boxPrice: Number(doc.boxPrice) || 0,
    boxFee: Number(doc.boxFee) || 0,
    discountPercent: Number(doc.discountPercent) || 0,
    maxItemPrice: doc.maxItemPrice != null ? Number(doc.maxItemPrice) : null,
    maxTotalPrice: doc.maxTotalPrice != null ? Number(doc.maxTotalPrice) : null,
    minBottles: Number(doc.minBottles) || 1,
    maxBottles: Number(doc.maxBottles) || 3,
    allowedSizes: Array.isArray(doc.allowedSizes) ? doc.allowedSizes : [],
    maxTotalMl: doc.maxTotalMl != null ? Number(doc.maxTotalMl) : null,
    allowedTiers: Array.isArray(doc.allowedTiers) ? doc.allowedTiers : [],
    terms: doc.terms || '',
    active: Boolean(doc.active),
    sortOrder: Number(doc.sortOrder) || 0,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  }
}

async function uniqueSlug(base, excludeId = null) {
  const root = slugify(base) || 'gift-set'
  let candidate = root
  let n = 2
  while (true) {
    const query = { slug: candidate }
    if (excludeId) query._id = { $ne: excludeId }
    const exists = await GiftSetPackage.findOne(query).select('_id').lean()
    if (!exists) return candidate
    candidate = `${root}-${n++}`
  }
}

function normalizeSizes(sizes) {
  if (!Array.isArray(sizes)) return []
  return [...new Set(sizes.map((s) => String(s).trim()).filter(Boolean))]
}

function normalizeTiers(tiers) {
  if (!Array.isArray(tiers)) return []
  return [...new Set(tiers.map((t) => String(t).trim()).filter(Boolean))]
}

export async function listPublic() {
  const docs = await GiftSetPackage.find({ active: true }).sort({ sortOrder: 1, createdAt: -1 })
  return docs.map(serializeGiftSet)
}

export async function listAdmin() {
  const docs = await GiftSetPackage.find().sort({ sortOrder: 1, createdAt: -1 })
  return docs.map(serializeGiftSet)
}

function escapeRegex(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

async function assertUniqueName(name, excludeId = null) {
  const trimmed = String(name ?? '').trim()
  if (!trimmed) return
  const query = { name: { $regex: new RegExp(`^${escapeRegex(trimmed)}$`, 'i') } }
  if (excludeId) query._id = { $ne: excludeId }
  const existing = await GiftSetPackage.findOne(query).select('_id').lean()
  if (existing) {
    throw conflict(`A custom box named "${trimmed}" already exists. Please use a different name.`)
  }
}

export async function create(input) {
  const trimmedName = input.name.trim()
  await assertUniqueName(trimmedName)
  const minBottles = Math.max(1, Math.floor(Number(input.minBottles) || 1))
  const maxBottles = Math.max(minBottles, Math.floor(Number(input.maxBottles) || minBottles))
  const slug = await uniqueSlug(input.slug || trimmedName)

  const doc = await GiftSetPackage.create({
    name: trimmedName,
    slug,
    badge: (input.badge || '').trim(),
    description: (input.description || '').trim(),
    image: (input.image || '').trim(),
    pricingMode: input.pricingMode === 'sum' ? 'sum' : 'fixed',
    boxPrice: Math.max(0, Number(input.boxPrice) || 0),
    boxFee: Math.max(0, Number(input.boxFee) || 0),
    discountPercent: Math.min(100, Math.max(0, Number(input.discountPercent) || 0)),
    maxItemPrice: input.maxItemPrice != null && input.maxItemPrice !== '' ? Math.max(0, Number(input.maxItemPrice)) : null,
    maxTotalPrice: input.maxTotalPrice != null && input.maxTotalPrice !== '' ? Math.max(0, Number(input.maxTotalPrice)) : null,
    minBottles,
    maxBottles,
    allowedSizes: normalizeSizes(input.allowedSizes),
    maxTotalMl: input.maxTotalMl != null && input.maxTotalMl !== '' ? Math.max(1, Number(input.maxTotalMl)) : null,
    allowedTiers: normalizeTiers(input.allowedTiers),
    terms: (input.terms || '').trim(),
    active: input.active !== undefined ? Boolean(input.active) : true,
    sortOrder: Number(input.sortOrder) || 0,
  })
  cache.invalidateTags(['gift-sets'])
  return serializeGiftSet(doc)
}

export async function update(id, input) {
  const doc = await GiftSetPackage.findById(id)
  if (!doc) throw notFound('Gift set package not found.')

  if (input.name !== undefined) {
    const trimmedName = input.name.trim()
    await assertUniqueName(trimmedName, doc._id)
    doc.name = trimmedName
  }
  if (input.slug !== undefined && input.slug.trim()) {
    doc.slug = await uniqueSlug(input.slug, doc._id)
  }
  if (input.badge !== undefined) doc.badge = String(input.badge).trim()
  if (input.description !== undefined) doc.description = String(input.description).trim()
  if (input.image !== undefined) doc.image = String(input.image).trim()
  if (input.pricingMode !== undefined) doc.pricingMode = input.pricingMode === 'sum' ? 'sum' : 'fixed'
  if (input.boxPrice !== undefined) doc.boxPrice = Math.max(0, Number(input.boxPrice) || 0)
  if (input.boxFee !== undefined) doc.boxFee = Math.max(0, Number(input.boxFee) || 0)
  if (input.discountPercent !== undefined) doc.discountPercent = Math.min(100, Math.max(0, Number(input.discountPercent) || 0))
  if (input.maxItemPrice !== undefined) {
    doc.maxItemPrice = input.maxItemPrice != null && input.maxItemPrice !== '' ? Math.max(0, Number(input.maxItemPrice)) : null
  }
  if (input.maxTotalPrice !== undefined) {
    doc.maxTotalPrice = input.maxTotalPrice != null && input.maxTotalPrice !== '' ? Math.max(0, Number(input.maxTotalPrice)) : null
  }
  if (input.minBottles !== undefined) doc.minBottles = Math.max(1, Math.floor(Number(input.minBottles) || 1))
  if (input.maxBottles !== undefined) doc.maxBottles = Math.max(1, Math.floor(Number(input.maxBottles) || 1))
  if (doc.maxBottles < doc.minBottles) doc.maxBottles = doc.minBottles
  if (input.allowedSizes !== undefined) doc.allowedSizes = normalizeSizes(input.allowedSizes)
  if (input.maxTotalMl !== undefined) {
    doc.maxTotalMl = input.maxTotalMl != null && input.maxTotalMl !== '' ? Math.max(1, Number(input.maxTotalMl)) : null
  }
  if (input.allowedTiers !== undefined) doc.allowedTiers = normalizeTiers(input.allowedTiers)
  if (input.terms !== undefined) doc.terms = String(input.terms).trim()
  if (input.active !== undefined) doc.active = Boolean(input.active)
  if (input.sortOrder !== undefined) doc.sortOrder = Number(input.sortOrder) || 0

  await doc.save()
  cache.invalidateTags(['gift-sets'])
  return serializeGiftSet(doc)
}

export async function remove(id) {
  const doc = await GiftSetPackage.findByIdAndDelete(id)
  if (!doc) throw notFound('Gift set package not found.')
  cache.invalidateTags(['gift-sets'])
  return { id: String(doc._id), deleted: true }
}

export { conflict }
