# Axe's Era Trade HUB

## Project Overview
- **Name**: Axe's Era Trade HUB
- **Goal**: A professional, global-scale B2B e-commerce marketplace connecting **Manufacturers**, **Wholesalers**, **Dropshippers**, and general **Buyers** across 190+ countries.
- **Core Features**:
  - Multi-role accounts (Buyer, Dropshipper, Manufacturer, Wholesaler)
  - Full product catalog with search, filters (category, country, price, dropship), sorting & pagination
  - Product detail pages with image gallery, tiered/bulk pricing, specs, reviews, related products
  - Verified supplier directory & individual supplier storefronts
  - **RFQ (Request for Quotation)** system — buyers post sourcing requests, suppliers submit competitive quotes
  - Shopping cart (multi-supplier aware) & checkout with Incoterms, shipping & payment method selection
  - **Payment gateway** — Stripe Checkout, with automatic demo/simulated mode when no Stripe key is configured
  - **Buyer ↔ Supplier messaging** — real conversation threads from "Contact Supplier" buttons
  - **Product sourcing** — dropshippers/buyers can curate a personal sourcing list from the catalog and import items straight into a connected store
  - **Store connections** — connect Shopify or WooCommerce (live REST sync) or Amazon/eBay/Etsy/BigCommerce (saved as "coming soon")
  - **Listings** — per-store sync-status tracking for every product pushed to an external store, with manual "Sync Now"
  - Order management with status tracking timeline (pending → confirmed → processing → shipped → delivered)
  - Wishlist
  - Seller Dashboard: sales stats, product CRUD, order management, RFQ browsing/quoting, connected stores, listings, company profile editor
  - Buyer/Dropshipper Dashboard: order & RFQ overview, wishlist, product sourcing, connected stores, listings

## URLs
- **Production**: https://globaltrade-hub.pages.dev
- **Latest deployment**: https://196232c3.globaltrade-hub.pages.dev
- **Local Sandbox Preview**: see the service URL provided by the sandbox (port 3000)
- **GitHub**: _Not yet connected_

## Functional Entry Points (API Reference)

### Payments
- `GET /api/payments/config` → `{provider: 'stripe'|'demo'}` — tells frontend which mode is active
- `POST /api/payments/checkout` body `{order_ids: number[]}` → Stripe: `{checkout_url, session_id}`; Demo: instantly marks orders `payment_status='paid'` and returns `{simulated:true, ...}`
- `GET /api/payments/confirm?session_id=...&order_ids=1,2` — called on return from Stripe's success_url, verifies session and finalizes payment (Stripe mode only)

### Messaging
- `GET /api/messages/conversations` — list threads for current user (buyer or seller side)
- `POST /api/messages/start` body `{supplier_id, product_id?, message}` — starts (or reuses existing) thread and sends first message
- `GET /api/messages/:id` — full thread + messages (marks as read)
- `POST /api/messages/:id/reply` body `{message}` — send reply
- Pages: `/messages` (inbox), `/messages/:id` (thread view)

### Store Connections
- `GET /api/stores/platforms` — metadata for all supported platforms (name, icon, live flag, help text)
- `GET /api/stores` — list current user's connected stores
- `POST /api/stores` body `{platform, store_name, store_url?, access_token?, api_key?, api_secret?}` — create + test connection
- `POST /api/stores/:id/test` — re-test credentials
- `POST /api/stores/:id/sync` — on-demand sync of all pending/error listings for that store (single request/response, no background jobs)
- `DELETE /api/stores/:id`
- Page: `/dashboard/stores`

### Listings
- `GET /api/listings` — list current user's product↔store sync mappings with status
- `POST /api/listings` body `{product_id, store_connection_id}` — create mapping + attempt push
- `DELETE /api/listings/:id`
- Page: `/dashboard/listings`

### Product Sourcing
- `GET /api/sourcing` — current user's saved/curated product list
- `POST /api/sourcing` body `{product_id, notes?}` — add product to sourcing list (409 if duplicate)
- `PUT /api/sourcing/:id` body `{custom_title?, custom_price?, notes?}`
- `DELETE /api/sourcing/:id`
- `POST /api/sourcing/:id/import` body `{store_connection_id}` — creates a `product_listings` row and pushes to the store
- Page: `/sourcing` (Browse Products tab + My Sourcing List tab)

### Existing (previously documented)
- `/products`, `/products/:slug`, `/suppliers`, `/suppliers/:slug`, `/rfq`, `/cart`, `/checkout`, `/orders`, `/orders/:id`, `/dashboard/*`, `/login`, `/register` — see previous sections below.

## Data Architecture
- **Storage**: Cloudflare D1 (SQLite, globally distributed)
- **Core Tables**: `users`, `sessions`, `suppliers`, `categories`, `products`, `product_price_tiers`, `rfqs`, `rfq_quotes`, `cart_items`, `orders`, `order_items`, `wishlist`, `reviews`
- **New Tables (migration 0002)**:
  - `conversations` (buyer_id, seller_user_id, supplier_id, product_id, subject, last_message, buyer_unread, seller_unread)
  - `conversation_messages` (conversation_id, sender_id, body, created_at)
  - `payments` (order_id, buyer_id, amount, currency, provider, provider_ref, status)
  - `store_connections` (user_id, platform, store_name, store_url, credentials, status, last_synced_at, last_sync_result, products_synced_count)
  - `product_listings` (product_id, store_connection_id, sync_status, external_id, external_url, error_message) — `UNIQUE(product_id, store_connection_id)`
  - `sourced_products` (user_id, product_id, custom_title, custom_price, notes, status, store_connection_id) — `UNIQUE(user_id, product_id)`
  - `orders` gained `payment_provider`, `payment_ref`, `paid_at` columns
- **Data Flow**:
  1. Manufacturers/Wholesalers register → auto-create a `suppliers` profile → list `products` (with optional bulk `product_price_tiers`)
  2. Buyers/Dropshippers browse `products`, add to `cart_items`, checkout → creates one `order` per supplier + `order_items`, then pay via `/api/payments/checkout` (Stripe or demo)
  3. Buyers can alternatively post an `rfq`; suppliers respond with `rfq_quotes`
  4. Any buyer/dropshipper can message a supplier from a product/supplier page → `conversations` + `conversation_messages`
  5. Dropshippers/buyers can save products to their `sourced_products` list, then import a saved product into a connected store, which creates a `product_listings` row and attempts a live push (Shopify/WooCommerce) or marks it "coming soon" (Amazon/eBay/Etsy/BigCommerce)
  6. Sessions are cookie-token based (`session_token` HttpOnly cookie), validated against the `sessions` table on every request via Hono middleware

## User Guide
1. **Browse as guest**: explore `/products`, `/suppliers`, `/rfq` without an account.
2. **Sign up**: go to `/register`, pick your role (Buyer, Dropshipper, Manufacturer, Wholesaler).
3. **Buyers/Dropshippers**:
   - Add products to cart → checkout → pay (Stripe or instant demo payment) → track orders in `/orders` or `/dashboard`.
   - Post sourcing requests at `/rfq`.
   - Message any supplier directly from a product or supplier page ("Contact Supplier" button) — view replies at `/messages`.
   - Curate products to source at `/sourcing`, connect your online store at `/dashboard/stores`, then import sourced products straight into that store.
   - Monitor sync status of everything you've pushed to your stores at `/dashboard/listings`.
4. **Manufacturers/Wholesalers**: manage your storefront at `/dashboard` — add products (`/dashboard/products`), fulfill orders (`/dashboard/orders`), respond to buyer RFQs (`/dashboard/rfqs`), reply to buyer messages (`/messages`), and edit your company profile (`/dashboard/profile`).

### Demo Accounts (password: `demo1234`)
| Role | Email |
|---|---|
| Buyer | buyer@demo.com |
| Dropshipper | dropshipper@demo.com |
| Manufacturer | manufacturer@demo.com |
| Wholesaler | wholesaler@demo.com |

The dropshipper demo account already has a sample Shopify store connection, a sample Amazon connection, a sample listing, and 3 sourced products pre-seeded so the new features can be explored immediately.

## Payment Gateway Details
- Uses raw `fetch()` calls to Stripe's REST API (Checkout Sessions) — no SDK, keeps the Worker bundle small.
- **Demo mode** is automatic: if the `STRIPE_SECRET_KEY` binding/secret is not set, checkout instantly marks the order as paid with `provider='demo'` so the full order lifecycle can be demonstrated end-to-end without a real Stripe account.
- **Live mode**: set the secret via `npx wrangler pages secret put STRIPE_SECRET_KEY --project-name globaltrade-hub` (and in `.dev.vars` locally) to enable real Stripe Checkout redirects.

## Store Connections / E-commerce Platforms
| Platform | Status | Notes |
|---|---|---|
| Shopify | ✅ Live | Admin REST API 2024-01, Custom App access token (`write_products` scope) |
| WooCommerce | ✅ Live | `wp-json/wc/v3`, Consumer Key/Secret (HTTP Basic auth) |
| Amazon Seller Central | 🚧 Coming soon | Requires SP-API OAuth + AWS request signing |
| eBay | 🚧 Coming soon | |
| Etsy | 🚧 Coming soon | |
| BigCommerce | 🚧 Coming soon | |

Sync is **manual/on-demand only** ("Sync Now" button) — Cloudflare Workers cannot run background/cron sync jobs within a single request, so there is no automatic polling or webhook-driven sync in this version.

## Tech Stack
- **Backend**: Hono (TypeScript) on Cloudflare Workers/Pages
- **Database**: Cloudflare D1 (SQLite)
- **Frontend**: Server-rendered HTML strings + vanilla JS (axios) + Tailwind CSS (CDN) + Font Awesome
- **Auth**: Custom cookie-session auth with SHA-256 password hashing (Web Crypto API, Workers-compatible)
- **Payments**: Stripe Checkout REST API (fetch-based, no SDK) + demo/simulated fallback
- **E-commerce connectors**: Shopify Admin REST API, WooCommerce REST API (both via fetch)

## Features Not Yet Implemented
- Real-time chat (messaging is request/response, no WebSockets — not supported on Workers)
- Automatic/background store sync (Workers has no cron/background jobs within this architecture — sync is manual "Sync Now")
- Amazon/eBay/Etsy/BigCommerce live sync (connections can be saved, but push is stubbed as "coming soon")
- Multi-language / multi-currency conversion (UI shows placeholders only)
- Image upload (currently uses external image URLs)
- Admin moderation panel
- Email notifications
- "Add to Sourcing List" button on the main `/products` browse grid (currently available on the dedicated `/sourcing` Browse tab and on individual product detail pages)

## Recommended Next Steps
1. Set a real `STRIPE_SECRET_KEY` secret to enable live Stripe payments
2. Add Amazon SP-API / eBay / Etsy / BigCommerce live connectors
3. Add image upload via Cloudflare R2 for product/supplier images
4. Add admin dashboard for supplier verification & content moderation
5. Consider a lightweight polling widget or manual refresh reminder for store sync status, since true background sync isn't possible on Workers

## Deployment
- **Platform**: Cloudflare Pages + D1 (deployed via the user's own Cloudflare account)
- **Status**: ✅ **Live in production** at https://globaltrade-hub.pages.dev
- **Cloudflare Pages project name**: `globaltrade-hub`
- **D1 database**: `globaltrade-hub-production` (remote, migrated with `0001_initial_schema.sql` + `0002_ecommerce_features.sql`, seeded with full demo dataset — 20 users, 18 suppliers, 35 products, 18 categories, plus sample conversations/store connections/listings/sourced products)
- **Local dev**: `npm run build && pm2 start ecosystem.config.cjs` (wrangler pages dev + local D1 SQLite)
- **Redeploy steps** (after further code changes):
  1. `npm run build`
  2. `npx wrangler pages deploy dist --project-name globaltrade-hub`
  3. If schema changes: add a new file under `migrations/` and run `npx wrangler d1 migrations apply globaltrade-hub-production --remote`
- **Verified in production**: homepage, product listing/detail, supplier directory, RFQ pages, login/register, cart add/get, session auth (cookie), payment checkout (demo mode, end-to-end order→paid), messaging (start conversation, list conversations, reply), store connections (list platforms, list/create stores), listings (list), product sourcing (list) — all return HTTP 200 with correct data end-to-end.
- **Last Updated**: 2026-07-20
