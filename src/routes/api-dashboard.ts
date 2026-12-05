import { Hono } from 'hono'
import type { AppBindings, AppVariables } from '../lib/middleware'
import {
  clamp,
  fsGetDoc,
  fsRunQuery,
  fsUpdateDoc,
  getSupplierByOwnerUid,
  invalidateCatalogCache,
  listProductsByOwner,
  listSuppliers,
  listUserRfqs,
  nonNeg,
  normalizeId,
} from '../lib/firestore-data'
import { FirestoreApiError } from '../lib/firestore-rest'

const api = new Hono<{ Bindings: AppBindings; Variables: AppVariables }>()

// GET /api/dashboard/stats - seller dashboard stats
api.get('/stats', async (c) => {
  const user = c.get('user')
  const idToken = c.get('idToken')
  if (!user || !idToken || !['manufacturer', 'wholesaler'].includes(user.role)) {
    return c.json({ error: 'Seller account required' }, 403)
  }

  const supplier = await getSupplierByOwnerUid(user.uid, idToken)
  if (!supplier) return c.json({ error: 'Supplier not found' }, 404)

  const [products, orderDocs] = await Promise.all([
    listProductsByOwner(user.uid, idToken).catch(() => []),
    fsRunQuery({
      collectionId: 'orders',
      where: [{ field: 'supplierOwnerUid', op: 'EQUAL', value: user.uid }],
      limit: 200,
      idToken,
    }).catch(() => []),
  ])

  const totalViews = products.reduce((sum, p) => sum + Number(p.views || 0), 0)
  const ordersRaw = orderDocs
    .map((d) => ({
      id: normalizeId(d.data.id ?? d._id),
      order_number: String(d.data.orderNumber || ''),
      buyer_uid: String(d.data.buyerUid || ''),
      total_amount: Number(d.data.totalAmount ?? 0),
      status: String(d.data.status || 'pending'),
      created_at: String(d.data.createdAt || new Date().toISOString()),
    }))
    .sort((a, b) => b.created_at.localeCompare(a.created_at))

  const totalRevenue = Number(ordersRaw.reduce((sum, o) => sum + o.total_amount, 0).toFixed(2))
  const pendingOrders = ordersRaw.filter((o) => o.status === 'pending').length
  const deliveredOrders = ordersRaw.filter((o) => o.status === 'delivered').length

  const profileCache = new Map<string, { fullName: string; companyName: string }>()
  const recentOrders = await Promise.all(
    ordersRaw.slice(0, 8).map(async (o) => {
      let buyer = profileCache.get(o.buyer_uid)
      if (!buyer && o.buyer_uid) {
        const p = await fsGetDoc(`userProfiles/${o.buyer_uid}`, idToken).catch(() => null)
        buyer = {
          fullName: String(p?.data?.fullName || 'Verified Buyer'),
          companyName: String(p?.data?.companyName || ''),
        }
        profileCache.set(o.buyer_uid, buyer)
      }
      return {
        id: o.id,
        order_number: o.order_number,
        total_amount: o.total_amount,
        status: o.status,
        created_at: o.created_at,
        buyer_name: buyer?.fullName || 'Verified Buyer',
        buyer_company: buyer?.companyName || '',
      }
    })
  )

  const topProducts = [...products]
    .sort((a, b) => b.total_orders - a.total_orders)
    .slice(0, 5)
    .map((p) => ({
      id: p.id,
      title: p.title,
      slug: p.slug,
      main_image: p.main_image,
      price_min: p.price_min,
      total_orders: p.total_orders,
      views: p.views,
      rating: p.rating,
    }))

  // Bucket orders by UTC day for trend chart
  const byDay = new Map<string, { day: string; orders: number; revenue: number }>()
  for (const o of ordersRaw) {
    const day = o.created_at.slice(0, 10)
    const entry = byDay.get(day) || { day, orders: 0, revenue: 0 }
    entry.orders += 1
    entry.revenue = Number((entry.revenue + o.total_amount).toFixed(2))
    byDay.set(day, entry)
  }
  const salesTrend = Array.from(byDay.values())
    .sort((a, b) => b.day.localeCompare(a.day))
    .slice(0, 14)

  return c.json({
    supplier,
    product_count: products.length,
    total_views: totalViews,
    order_stats: {
      total_orders: ordersRaw.length,
      total_revenue: totalRevenue,
      pending_orders: pendingOrders,
      delivered_orders: deliveredOrders,
    },
    recent_orders: recentOrders,
    top_products: topProducts,
    sales_trend: salesTrend,
  })
})

// GET /api/dashboard/products - seller & dropshipper's own products (for management)
api.get('/products', async (c) => {
  const user = c.get('user')
  const idToken = c.get('idToken')
  if (!user || !idToken || !['manufacturer', 'wholesaler', 'dropshipper'].includes(user.role)) {
    return c.json({ error: 'Seller or dropshipper account required' }, 403)
  }

  const products = await listProductsByOwner(user.uid, idToken)
  return c.json({
    products: products.map((p) => ({
      id: p.id,
      title: p.title,
      slug: p.slug,
      description: p.description,
      category_id: p.category_id,
      main_image: p.main_image,
      min_order_qty: p.min_order_qty,
      unit: p.unit,
      price_min: p.price_min,
      price_max: p.price_max,
      currency: p.currency,
      model_number: p.model_number,
      origin_country: p.origin_country,
      supply_ability: p.supply_ability,
      tags: p.tags || '',
      dropship_available: p.dropship_available,
      status: p.status,
      views: p.views,
      total_orders: p.total_orders,
      rating: p.rating,
      created_at: p.created_at,
    })),
  })
})

// PUT /api/dashboard/supplier - update supplier profile
api.put('/supplier', async (c) => {
  const user = c.get('user')
  const idToken = c.get('idToken')
  if (!user || !idToken || !['manufacturer', 'wholesaler'].includes(user.role)) {
    return c.json({ error: 'Seller account required' }, 403)
  }

  const supplier = await getSupplierByOwnerUid(user.uid, idToken)
  if (!supplier) return c.json({ error: 'Supplier not found' }, 404)

  const body = await c.req.json().catch(() => null)
  if (!body) return c.json({ error: 'Invalid body' }, 400)

  const patch: Record<string, unknown> = {}
  if (body.company_name !== undefined) patch.companyName = clamp(body.company_name, 160)
  if (body.business_type === 'manufacturer' || body.business_type === 'wholesaler') {
    patch.businessType = body.business_type
  }
  if (body.country !== undefined) patch.country = clamp(body.country, 80)
  if (body.city !== undefined) patch.city = clamp(body.city, 80)
  if (body.year_established !== undefined && body.year_established !== '' && body.year_established !== null) {
    const yr = Math.floor(Number(body.year_established))
    if (yr >= 1800 && yr <= 2100) patch.yearEstablished = yr
  }
  if (body.employees_range !== undefined) patch.employeesRange = clamp(body.employees_range, 40)
  if (body.main_products !== undefined) patch.mainProducts = clamp(body.main_products, 500)
  if (body.description !== undefined) patch.description = clamp(body.description, 4000)
  if (body.min_order_value !== undefined && body.min_order_value !== '' && body.min_order_value !== null) {
    patch.minOrderValue = nonNeg(body.min_order_value, 0)
  }

  if (Object.keys(patch).length === 0) {
    return c.json({ error: 'No fields to update' }, 400)
  }

  try {
    await fsUpdateDoc(`suppliers/${supplier.id}`, patch, ['updatedAt'], idToken)
    invalidateCatalogCache()
    return c.json({ success: true })
  } catch (err: any) {
    if (err instanceof FirestoreApiError) {
      return c.json({ error: err.message }, err.status === 403 ? 403 : 400)
    }
    return c.json({ error: err?.message || 'Failed to update supplier profile' }, 500)
  }
})

// GET /api/dashboard/buyer-stats - buyer/dropshipper dashboard
api.get('/buyer-stats', async (c) => {
  const user = c.get('user')
  const idToken = c.get('idToken')
  if (!user || !idToken) return c.json({ error: 'Login required' }, 401)

  const [orderDocs, rfqs, wishlistDocs, suppliers] = await Promise.all([
    fsRunQuery({
      collectionId: 'orders',
      where: [{ field: 'buyerUid', op: 'EQUAL', value: user.uid }],
      limit: 200,
      idToken,
    }).catch(() => []),
    listUserRfqs(user.uid, idToken).catch(() => []),
    fsRunQuery({
      parentPath: `users/${user.uid}`,
      collectionId: 'wishlistItems',
      limit: 200,
      idToken,
    }).catch(() => []),
    listSuppliers(),
  ])

  const supMap = new Map(suppliers.map((s) => [String(s.id), s.company_name]))
  const ordersRaw = orderDocs
    .map((d) => ({
      id: normalizeId(d.data.id ?? d._id),
      order_number: String(d.data.orderNumber || ''),
      total_amount: Number(d.data.totalAmount ?? 0),
      status: String(d.data.status || 'pending'),
      created_at: String(d.data.createdAt || new Date().toISOString()),
      supplier_name: supMap.get(String(d.data.supplierId)) || 'Global Supplier',
    }))
    .sort((a, b) => b.created_at.localeCompare(a.created_at))

  const activeSet = new Set(['pending', 'confirmed', 'processing', 'shipped'])

  return c.json({
    order_stats: {
      total_orders: ordersRaw.length,
      total_spent: Number(ordersRaw.reduce((sum, o) => sum + o.total_amount, 0).toFixed(2)),
      active_orders: ordersRaw.filter((o) => activeSet.has(o.status)).length,
    },
    rfq_stats: {
      total_rfqs: rfqs.length,
      open_rfqs: rfqs.filter((r) => r.status === 'open').length,
    },
    wishlist_count: wishlistDocs.length,
    recent_orders: ordersRaw.slice(0, 8),
  })
})

export default api
