# GlobalTrade Hub

## Project Overview
- **Name**: GlobalTrade Hub
- **Goal**: A professional, global-scale B2B e-commerce marketplace connecting **Manufacturers**, **Wholesalers**, **Dropshippers**, and general **Buyers** across 190+ countries.
- **Core Features**:
  - Multi-role accounts (Buyer, Dropshipper, Manufacturer, Wholesaler)
  - Full product catalog with search, filters (category, country, price, dropship), sorting & pagination
  - Product detail pages with image gallery, tiered/bulk pricing, specs, reviews, related products
  - Verified supplier directory & individual supplier storefronts
  - **RFQ (Request for Quotation)** system — buyers post sourcing requests, suppliers submit competitive quotes
  - Shopping cart (multi-supplier aware) & checkout with Incoterms, shipping & payment method selection
  - Order management with status tracking timeline (pending → confirmed → processing → shipped → delivered)
  - Wishlist
  - Seller Dashboard: sales stats, product CRUD, order management, RFQ browsing/quoting, company profile editor
  - Buyer/Dropshipper Dashboard: order & RFQ overview, wishlist

## URLs
- **Production**: https://globaltrade-hub.pages.dev
- **Latest deployment**: https://4fade9fc.globaltrade-hub.pages.dev
- **Local Sandbox Preview**: see the service URL provided by the sandbox (port 3000)
- **GitHub**: _Not yet connected_

## Data Architecture
- **Storage**: Cloudflare D1 (SQLite, globally distributed)
- **Core Tables**: `users`, `sessions`, `suppliers`, `categories`, `products`, `product_price_tiers`, `rfqs`, `rfq_quotes`, `cart_items`, `orders`, `order_items`, `wishlist`, `reviews`, `messages`
- **Data Flow**:
  1. Manufacturers/Wholesalers register → auto-create a `suppliers` profile → list `products` (with optional bulk `product_price_tiers`)
  2. Buyers/Dropshippers browse `products`, add to `cart_items`, checkout → creates one `order` per supplier + `order_items`
  3. Buyers can alternatively post an `rfq`; suppliers respond with `rfq_quotes`
  4. Sessions are cookie-token based (`session_token` HttpOnly cookie), validated against the `sessions` table on every request via Hono middleware

## User Guide
1. **Browse as guest**: explore `/products`, `/suppliers`, `/rfq` without an account.
2. **Sign up**: go to `/register`, pick your role (Buyer, Dropshipper, Manufacturer, Wholesaler).
3. **Buyers/Dropshippers**: add products to cart → checkout → track orders in `/orders` or `/dashboard`. Post sourcing requests at `/rfq`.
4. **Manufacturers/Wholesalers**: manage your storefront at `/dashboard` — add products (`/dashboard/products`), fulfill orders (`/dashboard/orders`), respond to buyer RFQs (`/dashboard/rfqs`), and edit your company profile (`/dashboard/profile`).

### Demo Accounts (password: `demo1234`)
| Role | Email |
|---|---|
| Buyer | buyer@demo.com |
| Dropshipper | dropshipper@demo.com |
| Manufacturer | manufacturer@demo.com |
| Wholesaler | wholesaler@demo.com |

## Tech Stack
- **Backend**: Hono (TypeScript) on Cloudflare Workers/Pages
- **Database**: Cloudflare D1 (SQLite)
- **Frontend**: Server-rendered HTML strings + vanilla JS (axios) + Tailwind CSS (CDN) + Font Awesome
- **Auth**: Custom cookie-session auth with SHA-256 password hashing (Web Crypto API, Workers-compatible)

## Features Not Yet Implemented
- Real payment gateway integration (Stripe/PayPal) — currently orders record a chosen payment method only, no live charge
- Buyer↔Supplier direct messaging (schema exists via `messages` table, UI not built)
- Multi-language / multi-currency conversion (UI shows placeholders only)
- Image upload (currently uses external image URLs)
- Admin moderation panel
- Email notifications

## Recommended Next Steps
1. Integrate Stripe/PayPal for real payment processing on checkout
2. Build the messaging UI on top of the existing `messages` table
3. Add image upload via Cloudflare R2 for product/supplier images
4. Add admin dashboard for supplier verification & content moderation
5. Deploy to Cloudflare Pages production (see below)

## Deployment
- **Platform**: Cloudflare Pages + D1 (deployed via the user's own Cloudflare account)
- **Status**: ✅ **Live in production** at https://globaltrade-hub.pages.dev
- **Cloudflare Pages project name**: `globaltrade-hub`
- **D1 database**: `globaltrade-hub-production` (remote, migrated + seeded with full demo dataset — 20 users, 18 suppliers, 35 products, 18 categories)
- **Local dev**: `npm run build && pm2 start ecosystem.config.cjs` (wrangler pages dev + local D1 SQLite)
- **Redeploy steps** (after further code changes):
  1. `npm run build`
  2. `npx wrangler pages deploy dist --project-name globaltrade-hub`
  3. If schema changes: add a new file under `migrations/` and run `npx wrangler d1 migrations apply globaltrade-hub-production --remote`
- **Verified in production**: homepage, product listing/detail, supplier directory, RFQ pages, login/register, cart add/get, session auth (cookie) — all return HTTP 200 with correct data end-to-end.
- **Last Updated**: 2026-07-11
