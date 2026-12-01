import { Order, Product, Review } from '../models/index.js'
import { conflict, forbidden, notFound, unprocessable } from '../middleware/error.js'
import { adminReview, publicReview } from '../lib/views.js'
import { destroyOwned } from './media.js'

/**
 * Reviews.
 *
 * Nothing a shopper submits is published straight away: a row arrives as
 * `Pending` and the admin's Reviews screen is what makes it public. That is the
 * whole reason `status` exists, and it is why `products.reviewStats()` only
 * counts `Published` rows — an unmoderated review must not move a star rating a
 * shopper is looking at.
 *
 * Photographs are the one place a shopper writes to Cloudinary, and they arrive
 * through `/api/uploads/review-images` first and are attached here by id, so the
 * upload can be retried or abandoned without leaving a half-written review
 * behind.
 */

/** The published reviews for a fragrance, newest first. */
export async function forProduct(productIdOrSlug, { limit = 50 } = {}) {
  const product = await resolveProduct(productIdOrSlug)
  if (!product) return []
  const rows = await Review.find({ product: product._id, status: 'Published' })
    .sort({ date: -1, createdAt: -1 })
    .limit(limit)
  return rows.map(publicReview)
}

/** `GET /api/admin/reviews` — the moderation queue. */
export async function adminList({ status, product, limit = 100 } = {}) {
  const query = {}
  if (status && status !== 'all') query.status = status
  if (product) query.product = product

  const rows = await Review.find(query)
    .sort({ status: 1, date: -1 })
    .limit(Math.min(Number(limit) || 100, 300))
    .populate('product', 'name slug')
  return rows.map(adminReview)
}

/**
 * Submit a review.
 *
 * `verified` is **derived, not accepted**: it is set when the reviewer has a
 * delivered order containing this fragrance. Letting the client claim
 * verification would make the badge meaningless, which is exactly what a
 * "Verified purchase" label must not be.
 */
export async function create(input, { customer = null } = {}) {
  const product = await resolveProduct(input.product ?? input.slug)
  if (!product) throw notFound('That fragrance does not exist.')

  const rating = Number(input.rating)
  if (!Number.isFinite(rating) || rating < 1 || rating > 5) throw unprocessable('A rating must be between 1 and 5.')

  const verified = customer ? await hasBought(customer._id, product._id) : false
  if (customer && !verified) {
    throw forbidden('Only customers whose order for this fragrance has been delivered can write a review.')
  }

  if (customer) {
    const existing = await Review.findOne({ product: product._id, customer: customer._id })
    if (existing) {
      throw conflict('You have already submitted a review for this fragrance.')
    }
  }

  return Review.create({
    product: product._id,
    customer: customer?._id ?? null,
    name: input.name || customer?.name || 'Verified Buyer',
    city: input.city || customer?.city || '',
    rating: Math.round(rating),
    title: input.title ?? '',
    body: input.body ?? '',
    date: new Date(),
    verified,
    photos: input.photoIds ?? [],
    photoCount: Number(input.photoCount) || 0,
    status: input.status ?? (verified ? 'Published' : 'Pending'),
  })
}

/** Has this patron had this fragrance delivered to them? */
export async function hasBought(customerId, productId) {
  const count = await Order.countDocuments({
    customer: customerId,
    status: 'Delivered',
    'items.product': productId,
  })
  return count > 0
}

/** Check whether the signed-in customer can review a given product slug/id. */
export async function eligibility(customerId, productIdOrSlug) {
  const product = await resolveProduct(productIdOrSlug)
  if (!product) return { canReview: false, hasReviewed: false, delivered: false, productId: null }
  const [delivered, existing] = await Promise.all([
    hasBought(customerId, product._id),
    Review.exists({ product: product._id, customer: customerId }),
  ])
  const hasReviewed = Boolean(existing)
  return {
    canReview: delivered && !hasReviewed,
    hasReviewed,
    delivered,
    productId: String(product._id),
  }
}

/** Customer's own reviews + delivered fragrances eligible for review. */
export async function forCustomer(customerId) {
  const [submittedRows, deliveredOrders] = await Promise.all([
    Review.find({ customer: customerId })
      .sort({ date: -1, createdAt: -1 })
      .populate('product', 'name slug images tier')
      .lean(),
    Order.find({ customer: customerId, status: 'Delivered' })
      .sort({ createdAt: -1 })
      .select('number createdAt items')
      .populate('items.product', 'name slug images tier')
      .lean(),
  ])

  const reviewedProductIds = new Set(
    submittedRows.map((r) => String(r.product?._id ?? r.product ?? '')).filter(Boolean),
  )

  const pendingMap = new Map()
  for (const order of deliveredOrders) {
    for (const item of order.items ?? []) {
      const prod = item.product
      const pid = String(prod?._id ?? item.product ?? '')
      if (!pid || reviewedProductIds.has(pid) || pendingMap.has(pid)) continue
      pendingMap.set(pid, {
        productId: pid,
        slug: prod?.slug || item.slug || '',
        name: prod?.name || item.name || 'Fragrance',
        tier: prod?.tier || 'Inspired',
        image: prod?.images?.[0] || item.image || '',
        orderNumber: order.number,
        deliveredDate: order.createdAt,
      })
    }
  }

  return {
    reviews: submittedRows.map((r) => ({
      id: String(r._id),
      productId: String(r.product?._id ?? r.product ?? ''),
      productName: r.product?.name || 'Fragrance',
      productSlug: r.product?.slug || '',
      productImage: r.product?.images?.[0] || '',
      rating: r.rating,
      title: r.title || '',
      body: r.body || '',
      status: r.status,
      verified: Boolean(r.verified),
      date: r.date || r.createdAt,
    })),
    pendingProducts: [...pendingMap.values()],
  }
}

/** Publish, reject, or return a review to the queue. */
export async function setStatus(id, status, { actor = null } = {}) {
  const review = await Review.findById(id)
  if (!review) throw notFound('That review does not exist.')
  review.status = status
  await review.save()
  return review
}

/** Mark a review as helpful. Increments only — there is no un-vote. */
export async function markHelpful(id) {
  const review = await Review.findByIdAndUpdate(id, { $inc: { helpful: 1 } }, { new: true })
  if (!review) throw notFound('That review does not exist.')
  return review
}

/** Delete a review, taking its photographs with it. */
export async function remove(id) {
  const review = await Review.findById(id)
  if (!review) throw notFound('That review does not exist.')
  await destroyOwned('review', review._id)
  await review.deleteOne()
  return review
}

/** Reported counts for a fragrance, for the admin's product drawer. */
export async function summaryFor(productId) {
  const rows = await Review.aggregate([
    { $match: { product: productId } },
    { $group: { _id: '$status', count: { $sum: 1 }, average: { $avg: '$rating' } } },
  ])
  return Object.fromEntries(rows.map((row) => [row._id, { count: row.count, average: Math.round(row.average * 10) / 10 }]))
}

/** Accept either an ObjectId or a slug, as the two callers each have one. */
async function resolveProduct(value) {
  const text = String(value ?? '')
  if (/^[a-f0-9]{24}$/i.test(text)) return Product.findById(text)
  return Product.findOne({ slug: text.toLowerCase() })
}

export default { forProduct, adminList, create, setStatus, markHelpful, remove, summaryFor, hasBought, eligibility, forCustomer }
