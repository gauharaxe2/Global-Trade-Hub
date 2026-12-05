// Pure, deterministic listing optimization, SEO scoring, and margin/pricing calculator
// shared by server APIs and unit tests.

export type OptimizationPlatform = 'hub' | 'shopify' | 'ebay' | 'cjdropshipping' | 'woocommerce'
export type MarkupType = 'percent' | 'fixed' | 'multiplier'

export interface PlatformFeeConfig {
  label: string
  feePercent: number
  fixedFee: number
  titleMaxChars: number
  titleIdealMin: number
  titleIdealMax: number
}

export const PLATFORM_CONFIGS: Record<OptimizationPlatform, PlatformFeeConfig> = {
  hub: {
    label: "Axe's Era Trade HUB",
    feePercent: 0,
    fixedFee: 0,
    titleMaxChars: 200,
    titleIdealMin: 35,
    titleIdealMax: 120,
  },
  shopify: {
    label: 'Shopify',
    feePercent: 2.9,
    fixedFee: 0.3,
    titleMaxChars: 255,
    titleIdealMin: 30,
    titleIdealMax: 70,
  },
  ebay: {
    label: 'eBay',
    feePercent: 13.25,
    fixedFee: 0.3,
    titleMaxChars: 80,
    titleIdealMin: 45,
    titleIdealMax: 80,
  },
  cjdropshipping: {
    label: 'CJdropshipping',
    feePercent: 0,
    fixedFee: 0,
    titleMaxChars: 200,
    titleIdealMin: 30,
    titleIdealMax: 120,
  },
  woocommerce: {
    label: 'WooCommerce',
    feePercent: 2.9,
    fixedFee: 0.3,
    titleMaxChars: 200,
    titleIdealMin: 30,
    titleIdealMax: 90,
  },
}

export interface PricingCalcInput {
  cost: number
  markupType: MarkupType
  markupValue: number
  shippingCost?: number
  platform?: OptimizationPlatform
  customFeePercent?: number
  customFixedFee?: number
  roundTo99?: boolean
}

export interface PricingCalcResult {
  cost: number
  shippingCost: number
  totalCost: number
  listedPrice: number
  compareAtPrice: number
  platformFee: number
  netProfit: number
  marginPct: number
  roiPct: number
  platform: OptimizationPlatform
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100
}

export function calculateListingPricing(input: PricingCalcInput): PricingCalcResult {
  const platform: OptimizationPlatform =
    input.platform && input.platform in PLATFORM_CONFIGS ? input.platform : 'hub'
  const cfg = PLATFORM_CONFIGS[platform]

  const cost = Math.max(0, Number.isFinite(input.cost) ? Number(input.cost) : 0)
  const shippingCost = Math.max(0, Number.isFinite(input.shippingCost) ? Number(input.shippingCost) : 0)
  const markupValue = Number.isFinite(input.markupValue) ? Number(input.markupValue) : 0
  const feePct =
    input.customFeePercent !== undefined && Number.isFinite(input.customFeePercent)
      ? Math.max(0, input.customFeePercent)
      : cfg.feePercent
  const fixedFee =
    input.customFixedFee !== undefined && Number.isFinite(input.customFixedFee)
      ? Math.max(0, input.customFixedFee)
      : cfg.fixedFee

  const totalCost = round2(cost + shippingCost)
  let listedPrice = totalCost

  if (input.markupType === 'percent') {
    listedPrice = totalCost * (1 + Math.max(-99, markupValue) / 100)
  } else if (input.markupType === 'multiplier') {
    listedPrice = totalCost * Math.max(0.01, markupValue)
  } else {
    listedPrice = totalCost + markupValue
  }

  listedPrice = Math.max(0, listedPrice)
  if (input.roundTo99 && listedPrice >= 1) {
    listedPrice = Math.floor(listedPrice) + 0.99
  }
  listedPrice = round2(listedPrice)

  const compareAtPrice = listedPrice > 0 ? round2(listedPrice * 1.2) : 0
  const platformFee = listedPrice > 0 ? round2(listedPrice * (feePct / 100) + fixedFee) : 0
  const netProfit = round2(listedPrice - totalCost - platformFee)
  const marginPct = listedPrice > 0 ? round2((netProfit / listedPrice) * 100) : 0
  const roiPct = totalCost > 0 ? round2((netProfit / totalCost) * 100) : 0

  return {
    cost: round2(cost),
    shippingCost: round2(shippingCost),
    totalCost,
    listedPrice,
    compareAtPrice,
    platformFee,
    netProfit,
    marginPct,
    roiPct,
    platform,
  }
}

export interface ListingQualityInput {
  title?: string
  description?: string
  mainImage?: string
  priceMin?: number
  priceMax?: number
  minOrderQty?: number
  categoryId?: string | number | null
  modelNumber?: string
  originCountry?: string
  supplyAbility?: string
  tags?: string
  priceTiersCount?: number
  dropshipAvailable?: boolean
  targetPlatforms?: OptimizationPlatform[]
}

export interface QualityCheck {
  id: string
  label: string
  passed: boolean
  points: number
  maxPoints: number
  tip: string
}

export interface ListingQualityResult {
  score: number
  grade: 'Excellent' | 'Good' | 'Fair' | 'Needs Work'
  checks: QualityCheck[]
  platformTitleStatus: Record<OptimizationPlatform, { length: number; max: number; ok: boolean }>
}

export function scoreProductListing(input: ListingQualityInput): ListingQualityResult {
  const title = String(input.title || '').trim()
  const desc = String(input.description || '').trim()
  const img = String(input.mainImage || '').trim()
  const priceMin = Number(input.priceMin ?? 0)
  const priceMax = Number(input.priceMax ?? 0)
  const sku = String(input.modelNumber || '').trim()
  const origin = String(input.originCountry || '').trim()
  const tagsList = String(input.tags || '')
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean)
  const tiers = Number(input.priceTiersCount ?? 0)
  const hasCategory = Boolean(input.categoryId && String(input.categoryId).trim() !== '')

  const titleWords = title ? title.split(/\s+/).filter(Boolean).length : 0
  const titleOk = title.length >= 25 && title.length <= 140 && titleWords >= 4
  const descOk = desc.length >= 120
  const imgOk = /^https?:\/\/.+/i.test(img) || img.startsWith('/')
  const priceOk = Number.isFinite(priceMin) && priceMin > 0 && (priceMax === 0 || priceMax >= priceMin)
  const tagsOk = tagsList.length >= 3
  const skuOk = sku.length >= 2
  const originOk = origin.length >= 2
  const tiersOk = tiers >= 2 || Boolean(input.dropshipAvailable)

  const checks: QualityCheck[] = [
    {
      id: 'title',
      label: 'SEO-friendly title (25–140 chars, 4+ words)',
      passed: titleOk,
      points: titleOk ? 20 : title.length >= 10 ? 10 : 0,
      maxPoints: 20,
      tip: 'Include brand/material, product type, key spec, and use case. Keep under 80 chars for eBay.',
    },
    {
      id: 'image',
      label: 'Primary product image URL',
      passed: imgOk,
      points: imgOk ? 20 : 0,
      maxPoints: 20,
      tip: 'Add a high-resolution HTTPS product photo (min 1000×1000px recommended).',
    },
    {
      id: 'description',
      label: 'Detailed description (120+ chars)',
      passed: descOk,
      points: descOk ? 20 : desc.length >= 40 ? 10 : 0,
      maxPoints: 20,
      tip: 'Cover key features, dimensions/specs, packaging, lead time, and warranty.',
    },
    {
      id: 'pricing',
      label: 'Valid unit pricing',
      passed: priceOk,
      points: priceOk ? 15 : 0,
      maxPoints: 15,
      tip: 'Set a clear unit price (and optional max price range) greater than $0.',
    },
    {
      id: 'category',
      label: 'Category assigned',
      passed: hasCategory,
      points: hasCategory ? 5 : 0,
      maxPoints: 5,
      tip: 'Assign a marketplace category so buyers and filters can find your listing.',
    },
    {
      id: 'tags',
      label: 'Search keywords / tags (3+)',
      passed: tagsOk,
      points: tagsOk ? 8 : tagsList.length > 0 ? 4 : 0,
      maxPoints: 8,
      tip: 'Add 3–8 comma-separated buyer keywords for Shopify tags and search indexing.',
    },
    {
      id: 'sku',
      label: 'SKU / model number',
      passed: skuOk,
      points: skuOk ? 5 : 0,
      maxPoints: 5,
      tip: 'Required for clean inventory syncing with eBay, Shopify, and CJdropshipping.',
    },
    {
      id: 'origin',
      label: 'Country of origin',
      passed: originOk,
      points: originOk ? 3 : 0,
      maxPoints: 3,
      tip: 'Helps international B2B buyers estimate duties and shipping transit.',
    },
    {
      id: 'tiers',
      label: 'Bulk price tiers or dropship enabled',
      passed: tiersOk,
      points: tiersOk ? 4 : 0,
      maxPoints: 4,
      tip: 'Add 2+ volume discount tiers for wholesalers or enable 1-piece dropshipping.',
    },
  ]

  const score = Math.min(100, checks.reduce((sum, c) => sum + c.points, 0))
  const grade: ListingQualityResult['grade'] =
    score >= 85 ? 'Excellent' : score >= 65 ? 'Good' : score >= 45 ? 'Fair' : 'Needs Work'

  const platformTitleStatus = {} as ListingQualityResult['platformTitleStatus']
  for (const key of Object.keys(PLATFORM_CONFIGS) as OptimizationPlatform[]) {
    const max = PLATFORM_CONFIGS[key].titleMaxChars
    platformTitleStatus[key] = {
      length: title.length,
      max,
      ok: title.length > 0 && title.length <= max,
    }
  }

  return { score, grade, checks, platformTitleStatus }
}

export interface OptimizeCopyInput {
  title: string
  description?: string
  categoryName?: string
  originCountry?: string
  unit?: string
  minOrderQty?: number
  modelNumber?: string
  supplyAbility?: string
  tags?: string
  dropshipAvailable?: boolean
  role?: string
  platform?: OptimizationPlatform
}

export interface OptimizeCopyResult {
  title: string
  description: string
  tags: string[]
  warnings: string[]
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'that', 'this', 'your', 'our', 'are', 'you', 'all', 'per', 'piece', 'pcs', 'set', 'new', 'hot', 'sale', 'best', 'high', 'quality',
])

function toSmartTitleCase(raw: string): string {
  const small = new Set(['a', 'an', 'and', 'as', 'at', 'by', 'for', 'in', 'of', 'on', 'or', 'to', 'with'])
  const cleaned = raw.replace(/\s+/g, ' ').replace(/[!@#$^*~`]+/g, '').trim()
  return cleaned
    .split(' ')
    .map((word, idx) => {
      if (!word) return ''
      if (/^[A-Z0-9\-/]{2,8}$/.test(word)) return word // Keep acronyms like USB, LED, OEM, 4K, IP67
      const lower = word.toLowerCase()
      if (idx > 0 && small.has(lower)) return lower
      return lower.charAt(0).toUpperCase() + lower.slice(1)
    })
    .join(' ')
}

export function truncateForPlatform(text: string, maxLen: number): string {
  const clean = text.replace(/\s+/g, ' ').trim()
  if (clean.length <= maxLen) return clean
  const slice = clean.slice(0, maxLen)
  const lastSpace = slice.lastIndexOf(' ')
  if (lastSpace > Math.floor(maxLen * 0.6)) {
    return slice.slice(0, lastSpace).replace(/[,|/\-:]+$/, '').trim()
  }
  return slice.trim()
}

export function extractKeywords(input: {
  title: string
  categoryName?: string
  originCountry?: string
  existingTags?: string
  dropshipAvailable?: boolean
  role?: string
}): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  const push = (t: string) => {
    const clean = t.toLowerCase().replace(/[^a-z0-9\s\-]/g, '').trim()
    if (!clean || clean.length < 2 || STOP_WORDS.has(clean) || seen.has(clean)) return
    seen.add(clean)
    result.push(clean)
  }

  for (const existing of String(input.existingTags || '').split(',')) {
    push(existing)
  }
  if (input.categoryName) push(input.categoryName)
  if (input.dropshipAvailable) push('dropshipping')
  if (input.role === 'manufacturer') push('factory direct')
  if (input.role === 'wholesaler') push('wholesale')
  if (input.originCountry) push(input.originCountry)
  for (const word of String(input.title || '').split(/[\s,/|()\-]+/)) {
    if (word.length >= 3) push(word)
  }

  return result.slice(0, 10)
}

export function optimizeListingCopy(input: OptimizeCopyInput): OptimizeCopyResult {
  const platform: OptimizationPlatform =
    input.platform && input.platform in PLATFORM_CONFIGS ? input.platform : 'hub'
  const maxChars = PLATFORM_CONFIGS[platform].titleMaxChars
  const warnings: string[] = []

  const rawTitle = String(input.title || '').trim()
  let optimizedTitle = toSmartTitleCase(rawTitle)

  if (optimizedTitle && optimizedTitle.length < 35) {
    const extras: string[] = []
    if (input.categoryName && !optimizedTitle.toLowerCase().includes(input.categoryName.toLowerCase())) {
      extras.push(input.categoryName)
    }
    if (input.role === 'manufacturer' && !/oem|factory/i.test(optimizedTitle)) {
      extras.push('Factory Direct')
    } else if (input.dropshipAvailable && platform !== 'ebay' && !/dropship/i.test(optimizedTitle)) {
      extras.push('Fast Dispatch')
    }
    if (extras.length > 0) {
      optimizedTitle = `${optimizedTitle} - ${extras.join(' ')}`
    }
  }

  if (optimizedTitle.length > maxChars) {
    warnings.push(`Title trimmed from ${optimizedTitle.length} to fit ${PLATFORM_CONFIGS[platform].label}'s ${maxChars}-character limit.`)
    optimizedTitle = truncateForPlatform(optimizedTitle, maxChars)
  }

  const baseDesc = String(input.description || '').replace(/\r\n/g, '\n').trim()
  const unit = String(input.unit || 'piece').trim() || 'piece'
  const moq = Math.max(1, Number(input.minOrderQty || 1))

  const highlights: string[] = []
  if (input.modelNumber) highlights.push(`• Model / SKU: ${input.modelNumber.trim()}`)
  if (input.categoryName) highlights.push(`• Category: ${input.categoryName.trim()}`)
  highlights.push(`• Minimum Order Quantity (MOQ): ${moq} ${unit}${moq > 1 ? 's' : ''}`)
  if (input.originCountry) highlights.push(`• Origin: ${input.originCountry.trim()}`)
  if (input.supplyAbility) highlights.push(`• Supply Capacity: ${input.supplyAbility.trim()}`)
  if (input.dropshipAvailable) {
    highlights.push('• Fulfillment: Single-unit dropshipping & bulk wholesale supported')
  } else {
    highlights.push('• Fulfillment: Bulk B2B wholesale & custom export packaging')
  }
  if (input.role === 'manufacturer') {
    highlights.push('• OEM / ODM: Custom branding and private-label inquiries welcome')
  }

  let optimizedDescription = baseDesc
  if (!optimizedDescription) {
    optimizedDescription = `${optimizedTitle || 'Commercial-grade product'} engineered for reliable resale and B2B procurement.\n\nKey Specifications & Trade Terms:\n${highlights.join('\n')}\n\nShipping & Support:\n• Quality-inspected prior to dispatch\n• Tracked international & regional shipping options\n• Direct messaging available for custom quotes and bulk tiers`
  } else if (!/Key Specifications|Trade Terms/i.test(optimizedDescription)) {
    optimizedDescription = `${optimizedDescription}\n\nKey Specifications & Trade Terms:\n${highlights.join('\n')}`
  }

  const tags = extractKeywords({
    title: optimizedTitle,
    categoryName: input.categoryName,
    originCountry: input.originCountry,
    existingTags: input.tags,
    dropshipAvailable: input.dropshipAvailable,
    role: input.role,
  })

  if (rawTitle.length < 12) {
    warnings.push('Original title is very short — consider adding material, size, color, or model details.')
  }

  return {
    title: optimizedTitle,
    description: optimizedDescription.slice(0, 4800),
    tags,
    warnings,
  }
}

export function formatDescriptionAsHtml(plainOrHtml: string): string {
  const trimmed = String(plainOrHtml || '').trim()
  if (!trimmed) return ''
  if (/<(p|ul|ol|li|div|br|h[1-6])\b/i.test(trimmed)) return trimmed

  const escape = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

  const lines = trimmed.split(/\r?\n/)
  const parts: string[] = []
  let inList = false

  for (const rawLine of lines) {
    const line = rawLine.trim()
    if (!line) {
      if (inList) {
        parts.push('</ul>')
        inList = false
      }
      continue
    }
    const bulletMatch = line.match(/^(?:[•\-*]|\d+\.)\s+(.+)$/)
    if (bulletMatch) {
      if (!inList) {
        parts.push('<ul>')
        inList = true
      }
      parts.push(`<li>${escape(bulletMatch[1])}</li>`)
    } else {
      if (inList) {
        parts.push('</ul>')
        inList = false
      }
      parts.push(`<p>${escape(line)}</p>`)
    }
  }
  if (inList) parts.push('</ul>')
  return parts.join('\n')
}
