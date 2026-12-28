import { Schema, model } from 'mongoose'
import { baseOptions } from './options.js'

/**
 * An admin-managed Gift Set Package rule that shoppers customize from live stock.
 *
 * Examples:
 *  - "Royal Attar Trio" — fixed ₹999, exactly 3 bottles, allowed sizes ['3ml', '6ml', '12ml'], max 30ml total.
 *  - "Build Your Box Under ₹1,500" — sum pricing with 10% off, 2–4 bottles, max ₹1,500 total value.
 */
export const GIFT_SET_PRICING_MODES = ['fixed', 'sum']

const giftSetPackageSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    badge: { type: String, default: '', trim: true },
    description: { type: String, default: '', trim: true },
    image: { type: String, default: '', trim: true },

    // Pricing rule
    pricingMode: { type: String, enum: GIFT_SET_PRICING_MODES, default: 'fixed' },
    /** Flat package price when pricingMode === 'fixed'. */
    boxPrice: { type: Number, default: 0, min: 0 },
    /** Optional gift box fee added on top when pricingMode === 'sum'. */
    boxFee: { type: Number, default: 0, min: 0 },
    /** Optional percentage discount off sum of chosen bottles when pricingMode === 'sum'. */
    discountPercent: { type: Number, default: 0, min: 0, max: 100 },

    // Price limits / conditions ("price range up to ₹X")
    maxItemPrice: { type: Number, default: null, min: 0 },
    maxTotalPrice: { type: Number, default: null, min: 0 },

    // Bottle count & capacity conditions
    minBottles: { type: Number, default: 2, min: 1, max: 20 },
    maxBottles: { type: Number, default: 3, min: 1, max: 20 },
    /** Empty array means any bottle size/ml is allowed. */
    allowedSizes: { type: [String], default: [] },
    /** Optional total ml capacity across all chosen bottles (e.g. 30 ml total). */
    maxTotalMl: { type: Number, default: null, min: 1 },
    /** Empty array means any tier (Original, Inspired, Attar, etc.) is allowed. */
    allowedTiers: { type: [String], default: [] },

    terms: { type: String, default: '', trim: true },
    active: { type: Boolean, default: true, index: true },
    sortOrder: { type: Number, default: 0 },
  },
  baseOptions,
)

export const GiftSetPackage = model('GiftSetPackage', giftSetPackageSchema)
export default GiftSetPackage
