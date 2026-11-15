// Automatic idempotent D1 database initialization & seeding
// Ensures schema (migrations 0001 + 0002) and seed data are present on cold start
// or after ephemeral container storage resets.

const SCHEMA_STATEMENTS: string[] = [
  `CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    full_name TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'buyer',
    company_name TEXT,
    country TEXT,
    phone TEXT,
    avatar_url TEXT,
    is_verified INTEGER DEFAULT 0,
    status TEXT DEFAULT 'active',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE INDEX IF NOT EXISTS idx_users_email ON users(email)`,
  `CREATE INDEX IF NOT EXISTS idx_users_role ON users(role)`,

  `CREATE TABLE IF NOT EXISTS sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    token TEXT UNIQUE NOT NULL,
    expires_at DATETIME NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_token ON sessions(token)`,

  `CREATE TABLE IF NOT EXISTS suppliers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    company_name TEXT NOT NULL,
    slug TEXT UNIQUE NOT NULL,
    business_type TEXT NOT NULL,
    country TEXT NOT NULL,
    city TEXT,
    year_established INTEGER,
    employees_range TEXT,
    main_products TEXT,
    certifications TEXT,
    description TEXT,
    logo_url TEXT,
    banner_url TEXT,
    verified_badge INTEGER DEFAULT 0,
    gold_supplier INTEGER DEFAULT 0,
    response_rate INTEGER DEFAULT 95,
    response_time TEXT DEFAULT '<24h',
    rating REAL DEFAULT 4.5,
    total_reviews INTEGER DEFAULT 0,
    total_transactions INTEGER DEFAULT 0,
    min_order_value REAL DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_suppliers_user ON suppliers(user_id)`,
  `CREATE INDEX IF NOT EXISTS idx_suppliers_country ON suppliers(country)`,
  `CREATE INDEX IF NOT EXISTS idx_suppliers_slug ON suppliers(slug)`,

  `CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    slug TEXT UNIQUE NOT NULL,
    parent_id INTEGER,
    icon TEXT,
    image_url TEXT,
    sort_order INTEGER DEFAULT 0,
    FOREIGN KEY (parent_id) REFERENCES categories(id)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_categories_parent ON categories(parent_id)`,

  `CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    supplier_id INTEGER NOT NULL,
    category_id INTEGER,
    title TEXT NOT NULL,
    slug TEXT UNIQUE NOT NULL,
    description TEXT,
    main_image TEXT,
    images TEXT,
    min_order_qty INTEGER DEFAULT 1,
    unit TEXT DEFAULT 'piece',
    price_min REAL NOT NULL,
    price_max REAL,
    currency TEXT DEFAULT 'USD',
    is_customizable INTEGER DEFAULT 0,
    supply_ability TEXT,
    origin_country TEXT,
    model_number TEXT,
    dropship_available INTEGER DEFAULT 1,
    status TEXT DEFAULT 'active',
    views INTEGER DEFAULT 0,
    total_orders INTEGER DEFAULT 0,
    rating REAL DEFAULT 4.5,
    total_reviews INTEGER DEFAULT 0,
    featured INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (supplier_id) REFERENCES suppliers(id),
    FOREIGN KEY (category_id) REFERENCES categories(id)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_products_supplier ON products(supplier_id)`,
  `CREATE INDEX IF NOT EXISTS idx_products_category ON products(category_id)`,
  `CREATE INDEX IF NOT EXISTS idx_products_slug ON products(slug)`,
  `CREATE INDEX IF NOT EXISTS idx_products_status ON products(status)`,
  `CREATE INDEX IF NOT EXISTS idx_products_featured ON products(featured)`,

  `CREATE TABLE IF NOT EXISTS product_price_tiers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL,
    min_qty INTEGER NOT NULL,
    max_qty INTEGER,
    price REAL NOT NULL,
    FOREIGN KEY (product_id) REFERENCES products(id)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_price_tiers_product ON product_price_tiers(product_id)`,

  `CREATE TABLE IF NOT EXISTS rfqs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    buyer_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    category_id INTEGER,
    description TEXT,
    quantity INTEGER,
    unit TEXT DEFAULT 'piece',
    target_price REAL,
    budget_max REAL,
    destination_country TEXT,
    deadline DATE,
    status TEXT DEFAULT 'open',
    quotes_count INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (buyer_id) REFERENCES users(id),
    FOREIGN KEY (category_id) REFERENCES categories(id)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_rfqs_buyer ON rfqs(buyer_id)`,
  `CREATE INDEX IF NOT EXISTS idx_rfqs_status ON rfqs(status)`,

  `CREATE TABLE IF NOT EXISTS rfq_quotes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    rfq_id INTEGER NOT NULL,
    supplier_id INTEGER NOT NULL,
    price REAL NOT NULL,
    lead_time TEXT,
    message TEXT,
    status TEXT DEFAULT 'pending',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (rfq_id) REFERENCES rfqs(id),
    FOREIGN KEY (supplier_id) REFERENCES suppliers(id)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_quotes_rfq ON rfq_quotes(rfq_id)`,
  `CREATE INDEX IF NOT EXISTS idx_quotes_supplier ON rfq_quotes(supplier_id)`,

  `CREATE TABLE IF NOT EXISTS cart_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    product_id INTEGER NOT NULL,
    quantity INTEGER NOT NULL DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id),
    FOREIGN KEY (product_id) REFERENCES products(id)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_cart_user ON cart_items(user_id)`,

  `CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_number TEXT UNIQUE NOT NULL,
    buyer_id INTEGER NOT NULL,
    supplier_id INTEGER NOT NULL,
    subtotal REAL NOT NULL,
    shipping_fee REAL DEFAULT 0,
    total_amount REAL NOT NULL,
    currency TEXT DEFAULT 'USD',
    status TEXT DEFAULT 'pending',
    payment_status TEXT DEFAULT 'unpaid',
    payment_method TEXT,
    incoterm TEXT DEFAULT 'FOB',
    shipping_address TEXT,
    shipping_country TEXT,
    tracking_number TEXT,
    notes TEXT,
    payment_provider TEXT,
    payment_ref TEXT,
    paid_at DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (buyer_id) REFERENCES users(id),
    FOREIGN KEY (supplier_id) REFERENCES suppliers(id)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_orders_buyer ON orders(buyer_id)`,
  `CREATE INDEX IF NOT EXISTS idx_orders_supplier ON orders(supplier_id)`,
  `CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status)`,

  `CREATE TABLE IF NOT EXISTS order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL,
    product_id INTEGER NOT NULL,
    product_title TEXT NOT NULL,
    product_image TEXT,
    quantity INTEGER NOT NULL,
    unit_price REAL NOT NULL,
    line_total REAL NOT NULL,
    FOREIGN KEY (order_id) REFERENCES orders(id),
    FOREIGN KEY (product_id) REFERENCES products(id)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id)`,

  `CREATE TABLE IF NOT EXISTS wishlist (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    product_id INTEGER NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id),
    FOREIGN KEY (product_id) REFERENCES products(id)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_wishlist_user ON wishlist(user_id)`,

  `CREATE TABLE IF NOT EXISTS reviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    rating INTEGER NOT NULL,
    comment TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (product_id) REFERENCES products(id),
    FOREIGN KEY (user_id) REFERENCES users(id)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_reviews_product ON reviews(product_id)`,

  `CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    from_user_id INTEGER NOT NULL,
    to_user_id INTEGER NOT NULL,
    product_id INTEGER,
    subject TEXT,
    body TEXT NOT NULL,
    is_read INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (from_user_id) REFERENCES users(id),
    FOREIGN KEY (to_user_id) REFERENCES users(id)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_messages_to ON messages(to_user_id)`,
  `CREATE INDEX IF NOT EXISTS idx_messages_from ON messages(from_user_id)`,

  `CREATE TABLE IF NOT EXISTS payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL,
    buyer_id INTEGER NOT NULL,
    amount REAL NOT NULL,
    currency TEXT DEFAULT 'USD',
    provider TEXT NOT NULL DEFAULT 'demo',
    provider_ref TEXT,
    status TEXT NOT NULL DEFAULT 'pending',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (order_id) REFERENCES orders(id),
    FOREIGN KEY (buyer_id) REFERENCES users(id)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_payments_order ON payments(order_id)`,
  `CREATE INDEX IF NOT EXISTS idx_payments_buyer ON payments(buyer_id)`,

  `CREATE TABLE IF NOT EXISTS conversations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    buyer_id INTEGER NOT NULL,
    seller_user_id INTEGER NOT NULL,
    supplier_id INTEGER,
    product_id INTEGER,
    subject TEXT,
    last_message TEXT,
    last_message_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    buyer_unread INTEGER DEFAULT 0,
    seller_unread INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (buyer_id) REFERENCES users(id),
    FOREIGN KEY (seller_user_id) REFERENCES users(id),
    FOREIGN KEY (supplier_id) REFERENCES suppliers(id),
    FOREIGN KEY (product_id) REFERENCES products(id)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_conversations_buyer ON conversations(buyer_id)`,
  `CREATE INDEX IF NOT EXISTS idx_conversations_seller ON conversations(seller_user_id)`,

  `CREATE TABLE IF NOT EXISTS conversation_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    conversation_id INTEGER NOT NULL,
    sender_id INTEGER NOT NULL,
    body TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (conversation_id) REFERENCES conversations(id),
    FOREIGN KEY (sender_id) REFERENCES users(id)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_conv_messages_conv ON conversation_messages(conversation_id)`,

  `CREATE TABLE IF NOT EXISTS store_connections (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    platform TEXT NOT NULL,
    store_name TEXT NOT NULL,
    store_url TEXT,
    api_key TEXT,
    api_secret TEXT,
    access_token TEXT,
    status TEXT DEFAULT 'connected',
    last_synced_at DATETIME,
    last_sync_result TEXT,
    products_synced_count INTEGER DEFAULT 0,
    meta TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_store_conn_user ON store_connections(user_id)`,

  `CREATE TABLE IF NOT EXISTS product_listings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL,
    store_connection_id INTEGER NOT NULL,
    external_id TEXT,
    external_url TEXT,
    listed_price REAL,
    sync_status TEXT DEFAULT 'pending',
    error_message TEXT,
    last_synced_at DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (product_id) REFERENCES products(id),
    FOREIGN KEY (store_connection_id) REFERENCES store_connections(id)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_listings_product ON product_listings(product_id)`,
  `CREATE INDEX IF NOT EXISTS idx_listings_store ON product_listings(store_connection_id)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_listings_unique ON product_listings(product_id, store_connection_id)`,

  `CREATE TABLE IF NOT EXISTS sourced_products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    product_id INTEGER NOT NULL,
    custom_title TEXT,
    custom_price REAL,
    notes TEXT,
    status TEXT DEFAULT 'saved',
    store_connection_id INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id),
    FOREIGN KEY (product_id) REFERENCES products(id),
    FOREIGN KEY (store_connection_id) REFERENCES store_connections(id)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_sourced_user ON sourced_products(user_id)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_sourced_unique ON sourced_products(user_id, product_id)`
]

const SEED_STATEMENTS: string[] = [
  `INSERT OR IGNORE INTO users (id, email, password_hash, full_name, role, company_name, country, phone, is_verified) VALUES
  (1, 'buyer@demo.com', '6136acb9c4b78c9d4ecdac0a8a21a863c770b15d3303f1f700c000f7e6fe6423', 'Alex Buyer', 'buyer', 'Alex Retail Co.', 'United States', '+1 555 1000', 1),
  (2, 'dropshipper@demo.com', '6136acb9c4b78c9d4ecdac0a8a21a863c770b15d3303f1f700c000f7e6fe6423', 'Dana Dropship', 'dropshipper', 'Dana Dropship Ventures', 'Canada', '+1 555 2000', 1),
  (3, 'manufacturer@demo.com', '6136acb9c4b78c9d4ecdac0a8a21a863c770b15d3303f1f700c000f7e6fe6423', 'Wei Zhang', 'manufacturer', 'Shenzhen Prime Electronics Co., Ltd.', 'China', '+86 755 8888 0001', 1),
  (4, 'wholesaler@demo.com', '6136acb9c4b78c9d4ecdac0a8a21a863c770b15d3303f1f700c000f7e6fe6423', 'Marco Rossi', 'wholesaler', 'Rossi Global Wholesale S.r.l.', 'Italy', '+39 02 8888 0001', 1)`,

  `INSERT OR IGNORE INTO users (id, email, password_hash, full_name, role, company_name, country, phone, is_verified) VALUES
  (5, 'contact@vietfab.com', '6136acb9c4b78c9d4ecdac0a8a21a863c770b15d3303f1f700c000f7e6fe6423', 'Nguyen Tran', 'manufacturer', 'VietFab Garment Manufacturing', 'Vietnam', '+84 28 3822 0001', 1),
  (6, 'sales@istanbultextile.com', '6136acb9c4b78c9d4ecdac0a8a21a863c770b15d3303f1f700c000f7e6fe6423', 'Emre Yilmaz', 'manufacturer', 'Istanbul Textile Mills A.S.', 'Turkey', '+90 212 555 0001', 1),
  (7, 'info@mumbaiplastics.in', '6136acb9c4b78c9d4ecdac0a8a21a863c770b15d3303f1f700c000f7e6fe6423', 'Raj Patel', 'manufacturer', 'Mumbai Plastics & Polymers Pvt. Ltd.', 'India', '+91 22 6666 0001', 1),
  (8, 'sales@seoultech.kr', '6136acb9c4b78c9d4ecdac0a8a21a863c770b15d3303f1f700c000f7e6fe6423', 'Min-jun Kim', 'manufacturer', 'Seoul Tech Innovations Co.', 'South Korea', '+82 2 555 0001', 1),
  (9, 'contact@bavariaparts.de', '6136acb9c4b78c9d4ecdac0a8a21a863c770b15d3303f1f700c000f7e6fe6423', 'Hans Mueller', 'manufacturer', 'Bavaria Precision Parts GmbH', 'Germany', '+49 89 555 0001', 1),
  (10, 'info@guangzhoutoys.com', '6136acb9c4b78c9d4ecdac0a8a21a863c770b15d3303f1f700c000f7e6fe6423', 'Li Ming', 'manufacturer', 'Guangzhou Toys & Games Co., Ltd.', 'China', '+86 20 8888 0002', 1),
  (11, 'sales@jakartafurniture.id', '6136acb9c4b78c9d4ecdac0a8a21a863c770b15d3303f1f700c000f7e6fe6423', 'Budi Santoso', 'manufacturer', 'Jakarta Furniture Works', 'Indonesia', '+62 21 555 0001', 1),
  (12, 'wholesale@dallashome.com', '6136acb9c4b78c9d4ecdac0a8a21a863c770b15d3303f1f700c000f7e6fe6423', 'Sarah Johnson', 'wholesaler', 'Dallas Home Goods Wholesale', 'United States', '+1 214 555 0001', 1),
  (13, 'contact@barcelonabeauty.es', '6136acb9c4b78c9d4ecdac0a8a21a863c770b15d3303f1f700c000f7e6fe6423', 'Laura Garcia', 'wholesaler', 'Barcelona Beauty Distribution', 'Spain', '+34 93 555 0001', 1),
  (14, 'sales@dhakaapparel.bd', '6136acb9c4b78c9d4ecdac0a8a21a863c770b15d3303f1f700c000f7e6fe6423', 'Kamal Hossain', 'manufacturer', 'Dhaka Apparel Exports Ltd.', 'Bangladesh', '+880 2 555 0001', 1),
  (15, 'info@osakaelectronics.jp', '6136acb9c4b78c9d4ecdac0a8a21a863c770b15d3303f1f700c000f7e6fe6423', 'Yuki Tanaka', 'manufacturer', 'Osaka Electronics Manufacturing', 'Japan', '+81 6 555 0001', 1),
  (16, 'sales@mexicoautoparts.mx', '6136acb9c4b78c9d4ecdac0a8a21a863c770b15d3303f1f700c000f7e6fe6423', 'Carlos Hernandez', 'manufacturer', 'Mexico Auto Parts Manufacturing', 'Mexico', '+52 55 555 0001', 1),
  (17, 'contact@dubaijewelry.ae', '6136acb9c4b78c9d4ecdac0a8a21a863c770b15d3303f1f700c000f7e6fe6423', 'Ahmed Al-Farsi', 'wholesaler', 'Dubai Jewelry Trading LLC', 'UAE', '+971 4 555 0001', 1),
  (18, 'sales@warsawmachinery.pl', '6136acb9c4b78c9d4ecdac0a8a21a863c770b15d3303f1f700c000f7e6fe6423', 'Piotr Kowalski', 'manufacturer', 'Warsaw Industrial Machinery Sp.', 'Poland', '+48 22 555 0001', 1),
  (19, 'info@saopaulofood.br', '6136acb9c4b78c9d4ecdac0a8a21a863c770b15d3303f1f700c000f7e6fe6423', 'Joao Silva', 'wholesaler', 'Sao Paulo Food Packaging Co.', 'Brazil', '+55 11 555 0001', 1),
  (20, 'contact@bangkoksports.th', '6136acb9c4b78c9d4ecdac0a8a21a863c770b15d3303f1f700c000f7e6fe6423', 'Somchai Wong', 'manufacturer', 'Bangkok Sports Equipment Co.', 'Thailand', '+66 2 555 0001', 1)`,

  `INSERT OR IGNORE INTO categories (id, name, slug, parent_id, icon, sort_order) VALUES
  (1, 'Consumer Electronics', 'consumer-electronics', NULL, 'fas fa-mobile-screen', 1),
  (2, 'Apparel & Fashion', 'apparel-fashion', NULL, 'fas fa-shirt', 2),
  (3, 'Home & Garden', 'home-garden', NULL, 'fas fa-couch', 3),
  (4, 'Industrial Machinery', 'industrial-machinery', NULL, 'fas fa-gears', 4),
  (5, 'Beauty & Personal Care', 'beauty-personal-care', NULL, 'fas fa-spa', 5),
  (6, 'Toys & Games', 'toys-games', NULL, 'fas fa-puzzle-piece', 6),
  (7, 'Automotive & Parts', 'automotive-parts', NULL, 'fas fa-car', 7),
  (8, 'Sports & Outdoors', 'sports-outdoors', NULL, 'fas fa-dumbbell', 8),
  (9, 'Jewelry & Accessories', 'jewelry-accessories', NULL, 'fas fa-gem', 9),
  (10, 'Packaging & Printing', 'packaging-printing', NULL, 'fas fa-box-open', 10),
  (11, 'Furniture', 'furniture', NULL, 'fas fa-chair', 11),
  (12, 'Textiles & Fabrics', 'textiles-fabrics', NULL, 'fas fa-scroll', 12)`,

  `INSERT OR IGNORE INTO categories (id, name, slug, parent_id, icon, sort_order) VALUES
  (101, 'Smartphones & Accessories', 'smartphones-accessories', 1, 'fas fa-mobile', 1),
  (102, 'Audio Devices', 'audio-devices', 1, 'fas fa-headphones', 2),
  (103, 'Wearable Tech', 'wearable-tech', 1, 'fas fa-clock', 3),
  (201, 'Men''s Clothing', 'mens-clothing', 2, 'fas fa-shirt', 1),
  (202, 'Women''s Clothing', 'womens-clothing', 2, 'fas fa-person-dress', 2),
  (203, 'Footwear', 'footwear', 2, 'fas fa-shoe-prints', 3)`,

  `INSERT OR IGNORE INTO suppliers (id, user_id, company_name, slug, business_type, country, city, year_established, employees_range, main_products, certifications, description, verified_badge, gold_supplier, response_rate, response_time, rating, total_reviews, total_transactions, min_order_value) VALUES
  (1, 3, 'Shenzhen Prime Electronics Co., Ltd.', 'shenzhen-prime-electronics', 'manufacturer', 'China', 'Shenzhen', 2008, '500-1000', 'Bluetooth Speakers, Wireless Earbuds, Smartwatches', '["ISO 9001","CE","RoHS","FCC"]', 'Shenzhen Prime Electronics is a leading OEM/ODM manufacturer of consumer electronics with over 15 years of export experience to 80+ countries. We specialize in audio devices, wearables and smart home gadgets with in-house R&D and full customization support.', 1, 1, 98, '<2h', 4.8, 342, 5820, 500),
  (2, 4, 'Rossi Global Wholesale S.r.l.', 'rossi-global-wholesale', 'wholesaler', 'Italy', 'Milan', 1995, '50-100', 'Leather Goods, Fashion Accessories, Home Decor', '["ISO 9001"]', 'Rossi Global Wholesale has been a trusted European distributor of premium Italian-made leather goods and home decor for nearly 30 years, serving retailers and dropshippers across the EU and beyond.', 1, 0, 92, '<24h', 4.6, 128, 1450, 300),
  (3, 5, 'VietFab Garment Manufacturing', 'vietfab-garment', 'manufacturer', 'Vietnam', 'Ho Chi Minh City', 2011, '1000-5000', 'T-Shirts, Hoodies, Activewear, Custom Apparel', '["WRAP","OEKO-TEX","BSCI"]', 'VietFab is a full-service garment manufacturer producing for major global apparel brands. We offer low MOQs for startups and full customization including printing, embroidery, and private labeling.', 1, 1, 95, '<12h', 4.7, 289, 3200, 200),
  (4, 6, 'Istanbul Textile Mills A.S.', 'istanbul-textile-mills', 'manufacturer', 'Turkey', 'Istanbul', 1978, '500-1000', 'Cotton Fabrics, Towels, Bedding, Home Textiles', '["OEKO-TEX","GOTS"]', 'A century-old heritage textile manufacturer producing premium cotton fabrics, towels and bedding using traditional Turkish craftsmanship combined with modern automated looms.', 1, 0, 90, '<24h', 4.5, 156, 2100, 250),
  (5, 7, 'Mumbai Plastics & Polymers Pvt. Ltd.', 'mumbai-plastics-polymers', 'manufacturer', 'India', 'Mumbai', 2002, '100-500', 'Plastic Packaging, Containers, Injection Molded Parts', '["ISO 9001","ISO 14001"]', 'Mumbai Plastics is a leading manufacturer of custom injection-molded plastic products, packaging solutions and industrial components serving clients across Asia, Europe and North America.', 0, 0, 88, '<24h', 4.3, 94, 980, 150),
  (6, 8, 'Seoul Tech Innovations Co.', 'seoul-tech-innovations', 'manufacturer', 'South Korea', 'Seoul', 2015, '100-500', 'Smart Home Devices, LED Lighting, IoT Sensors', '["CE","KC","FCC"]', 'Seoul Tech Innovations designs and manufactures cutting-edge smart home and IoT products, combining Korean design excellence with reliable mass production capabilities.', 1, 1, 97, '<2h', 4.9, 201, 1680, 400),
  (7, 9, 'Bavaria Precision Parts GmbH', 'bavaria-precision-parts', 'manufacturer', 'Germany', 'Munich', 1985, '200-500', 'CNC Machined Parts, Industrial Bearings, Automotive Components', '["ISO 9001","IATF 16949","TUV"]', 'German engineering excellence since 1985. Bavaria Precision Parts supplies high-tolerance CNC machined components to automotive, aerospace and industrial machinery manufacturers worldwide.', 1, 0, 94, '<12h', 4.8, 178, 2340, 1000),
  (8, 10, 'Guangzhou Toys & Games Co., Ltd.', 'guangzhou-toys-games', 'manufacturer', 'China', 'Guangzhou', 2005, '500-1000', 'Plush Toys, Educational Toys, Action Figures', '["ISO 9001","EN71","ASTM F963"]', 'One of China''s largest toy manufacturers, Guangzhou Toys produces safe, high-quality toys for global retailers, with strict compliance to international safety standards.', 1, 1, 96, '<6h', 4.6, 267, 4100, 200),
  (9, 11, 'Jakarta Furniture Works', 'jakarta-furniture-works', 'manufacturer', 'Indonesia', 'Jakarta', 1999, '100-500', 'Teak Furniture, Rattan Furniture, Outdoor Furniture', '["FSC","ISO 9001"]', 'Jakarta Furniture Works crafts sustainable teak and rattan furniture using responsibly sourced materials, exporting premium indoor and outdoor furniture worldwide.', 0, 0, 85, '<24h', 4.4, 87, 620, 500),
  (10, 12, 'Dallas Home Goods Wholesale', 'dallas-home-goods', 'wholesaler', 'United States', 'Dallas', 2010, '50-100', 'Kitchenware, Home Decor, Storage Solutions', '["ISO 9001"]', 'Dallas Home Goods Wholesale is a domestic US distributor offering fast-shipping home goods perfect for dropshippers and retailers seeking quick US-based fulfillment.', 1, 0, 93, '<12h', 4.5, 142, 1890, 100),
  (11, 13, 'Barcelona Beauty Distribution', 'barcelona-beauty-distribution', 'wholesaler', 'Spain', 'Barcelona', 2013, '20-50', 'Skincare, Cosmetics, Hair Care Products', '["ISO 22716","CPNP"]', 'Barcelona Beauty Distribution sources and distributes European-made cosmetics and skincare products, offering private label and dropship-ready beauty solutions.', 1, 0, 91, '<24h', 4.6, 103, 890, 150),
  (12, 14, 'Dhaka Apparel Exports Ltd.', 'dhaka-apparel-exports', 'manufacturer', 'Bangladesh', 'Dhaka', 1990, '1000-5000', 'Denim, Knitwear, Uniforms', '["WRAP","BSCI","OEKO-TEX"]', 'One of Bangladesh''s largest apparel exporters, serving major global fashion brands with sustainable, ethically-produced denim and knitwear at competitive prices.', 1, 0, 89, '<24h', 4.4, 198, 3450, 300),
  (13, 15, 'Osaka Electronics Manufacturing', 'osaka-electronics', 'manufacturer', 'Japan', 'Osaka', 1972, '500-1000', 'Precision Sensors, Camera Modules, Circuit Boards', '["ISO 9001","JIS"]', 'A trusted Japanese electronics manufacturer known for precision engineering and rigorous quality control, supplying components to global electronics brands.', 1, 1, 99, '<2h', 4.9, 234, 2980, 800),
  (14, 16, 'Mexico Auto Parts Manufacturing', 'mexico-auto-parts', 'manufacturer', 'Mexico', 'Mexico City', 1998, '200-500', 'Brake Systems, Engine Parts, Suspension Components', '["ISO/TS 16949","ISO 9001"]', 'Mexico Auto Parts Manufacturing serves North American automotive aftermarket with high-quality, competitively priced replacement parts and OEM components.', 0, 0, 87, '<24h', 4.3, 76, 540, 400),
  (15, 17, 'Dubai Jewelry Trading LLC', 'dubai-jewelry-trading', 'wholesaler', 'UAE', 'Dubai', 2007, '20-50', 'Gold Jewelry, Diamond Jewelry, Fashion Accessories', '["Kimberley Process","ISO 9001"]', 'Dubai Jewelry Trading is a premier Middle East wholesaler of fine jewelry, connecting international buyers with authentic, certified gold and diamond pieces.', 1, 1, 95, '<6h', 4.7, 165, 1230, 1000),
  (16, 18, 'Warsaw Industrial Machinery Sp.', 'warsaw-industrial-machinery', 'manufacturer', 'Poland', 'Warsaw', 1980, '200-500', 'Packaging Machines, Conveyor Systems, Industrial Automation', '["CE","ISO 9001"]', 'Warsaw Industrial Machinery designs and builds custom industrial automation and packaging equipment for manufacturers across Europe and the CIS region.', 0, 0, 86, '<24h', 4.2, 58, 410, 2000),
  (17, 19, 'Sao Paulo Food Packaging Co.', 'saopaulo-food-packaging', 'wholesaler', 'Brazil', 'Sao Paulo', 2001, '100-500', 'Food Containers, Biodegradable Packaging, Labels', '["FDA","ISO 22000"]', 'Leading South American supplier of sustainable food packaging solutions, serving restaurants, food brands and distributors across Latin America.', 1, 0, 90, '<24h', 4.5, 112, 780, 200),
  (18, 20, 'Bangkok Sports Equipment Co.', 'bangkok-sports-equipment', 'manufacturer', 'Thailand', 'Bangkok', 2009, '100-500', 'Fitness Equipment, Yoga Accessories, Sports Apparel', '["ISO 9001","CE"]', 'Bangkok Sports Equipment manufactures affordable, quality fitness and sports gear for gyms, retailers and e-commerce sellers worldwide.', 1, 0, 92, '<12h', 4.6, 134, 1120, 150)`,

  `INSERT OR IGNORE INTO products (id, supplier_id, category_id, title, slug, description, main_image, images, min_order_qty, unit, price_min, price_max, currency, supply_ability, origin_country, model_number, dropship_available, status, views, total_orders, rating, total_reviews, featured) VALUES
  (1, 1, 102, 'TWS Wireless Bluetooth 5.3 Earbuds with ANC Charging Case', 'tws-wireless-bluetooth-earbuds-anc', 'Premium true wireless earbuds featuring active noise cancellation, 30-hour battery life with charging case, IPX5 waterproof rating, and touch controls. Perfect for private label branding with customizable packaging options.', 'https://images.unsplash.com/photo-1590658268037-6bf12165a8df?w=600', '["https://images.unsplash.com/photo-1590658268037-6bf12165a8df?w=600","https://images.unsplash.com/photo-1590658165737-15a047b7c1cd?w=600","https://images.unsplash.com/photo-1608156639585-b3a032ef9689?w=600"]', 50, 'piece', 8.50, 12.90, 'USD', '100,000 pieces/month', 'China', 'STE-TWS530', 1, 'active', 4820, 312, 4.7, 156, 1),
  (2, 1, 102, 'Portable Bluetooth Speaker Waterproof IPX7 RGB Light', 'portable-bluetooth-speaker-waterproof-rgb', 'Rugged outdoor Bluetooth speaker with 360-degree sound, RGB ambient lighting, IPX7 waterproof rating and 24-hour playtime. Ideal for pool parties, camping and outdoor events.', 'https://images.unsplash.com/photo-1608043152269-423dbba4e7e1?w=600', '["https://images.unsplash.com/photo-1608043152269-423dbba4e7e1?w=600","https://images.unsplash.com/photo-1545454675-3531b543be5d?w=600"]', 100, 'piece', 6.20, 9.80, 'USD', '80,000 pieces/month', 'China', 'STE-SPK720', 1, 'active', 3210, 198, 4.5, 89, 1),
  (3, 1, 103, 'Smart Fitness Watch Health Tracker Heart Rate Monitor', 'smart-fitness-watch-health-tracker', 'Advanced fitness smartwatch with continuous heart rate monitoring, SpO2 tracking, 100+ sport modes, 7-day battery life, and full smartphone notification sync. Compatible with iOS and Android.', 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=600', '["https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=600","https://images.unsplash.com/photo-1579586337278-3befd40fd17a?w=600"]', 50, 'piece', 11.00, 18.50, 'USD', '60,000 pieces/month', 'China', 'STE-SW450', 1, 'active', 5640, 401, 4.8, 234, 1),
  (4, 1, 101, 'Fast Charging USB-C Cable Braided Nylon 6ft', 'fast-charging-usb-c-cable-braided', 'Durable braided nylon USB-C charging cables supporting 60W fast charging and 480Mbps data transfer. Available in multiple colors and lengths, perfect for retail and dropshipping.', 'https://images.unsplash.com/photo-1583863788434-e58a36330cf0?w=600', '["https://images.unsplash.com/photo-1583863788434-e58a36330cf0?w=600"]', 200, 'piece', 0.85, 1.40, 'USD', '500,000 pieces/month', 'China', 'STE-CBL600', 1, 'active', 2140, 567, 4.4, 98, 0),
  (5, 6, 101, 'Smart LED Strip Lights WiFi RGB App Control 5m', 'smart-led-strip-lights-wifi-rgb', 'WiFi-enabled smart LED strip lights compatible with Alexa and Google Home, 16 million colors, music sync mode, and easy app control. Great for home decor and gaming setups.', 'https://images.unsplash.com/photo-1558002038-1055907df827?w=600', '["https://images.unsplash.com/photo-1558002038-1055907df827?w=600","https://images.unsplash.com/photo-1550985616-10810253b84d?w=600"]', 100, 'piece', 4.20, 6.90, 'USD', '150,000 pieces/month', 'South Korea', 'STI-LED500', 1, 'active', 3890, 276, 4.9, 178, 1),
  (6, 6, 101, 'Smart Home Security Camera 2K WiFi Night Vision', 'smart-home-security-camera-2k-wifi', 'Indoor/outdoor smart security camera with 2K resolution, color night vision, two-way audio, motion detection alerts and cloud/local storage options.', 'https://images.unsplash.com/photo-1558002038-bb0237f4e204?w=600', '["https://images.unsplash.com/photo-1558002038-bb0237f4e204?w=600"]', 50, 'piece', 15.80, 24.50, 'USD', '40,000 pieces/month', 'South Korea', 'STI-CAM200', 1, 'active', 2980, 145, 4.6, 87, 0),
  (7, 13, 101, 'Precision Camera Module 48MP for Smartphone Assembly', 'precision-camera-module-48mp-smartphone', 'High-precision 48MP camera module for smartphone OEM assembly, featuring advanced autofocus, low-light performance and OIS stabilization technology.', 'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?w=600', '["https://images.unsplash.com/photo-1516035069371-29a1b244cc32?w=600"]', 1000, 'piece', 3.50, 5.20, 'USD', '2,000,000 pieces/month', 'Japan', 'OEM-CAM48', 0, 'active', 1230, 45, 4.9, 23, 0),
  (8, 3, 201, 'Custom Printed Cotton T-Shirts Bulk Wholesale', 'custom-printed-cotton-tshirts-bulk', '100% combed cotton t-shirts available for custom screen printing, embroidery and private labeling. Low MOQ perfect for startups, streetwear brands and dropshipping stores.', 'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?w=600', '["https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?w=600","https://images.unsplash.com/photo-1583743814966-8936f5b7be1a?w=600"]', 100, 'piece', 2.80, 4.50, 'USD', '200,000 pieces/month', 'Vietnam', 'VF-TSH100', 1, 'active', 4120, 389, 4.6, 201, 1),
  (9, 3, 201, 'Premium Fleece Pullover Hoodies Custom Logo', 'premium-fleece-pullover-hoodies-custom', 'Heavyweight 320gsm fleece hoodies with customizable embroidered or printed logos. Available in 15+ colors with full size range from XS to 5XL.', 'https://images.unsplash.com/photo-1556821840-3a63f95609a7?w=600', '["https://images.unsplash.com/photo-1556821840-3a63f95609a7?w=600"]', 100, 'piece', 6.50, 10.20, 'USD', '150,000 pieces/month', 'Vietnam', 'VF-HD200', 1, 'active', 3450, 267, 4.7, 145, 1),
  (10, 3, 8, 'Moisture-Wicking Athletic Performance T-Shirts', 'moisture-wicking-athletic-performance-tshirts', 'Lightweight, breathable performance shirts made with moisture-wicking polyester fabric, ideal for gyms, sports teams and activewear brands.', 'https://images.unsplash.com/photo-1571945153237-4929e783af4a?w=600', '["https://images.unsplash.com/photo-1571945153237-4929e783af4a?w=600"]', 150, 'piece', 3.90, 6.10, 'USD', '100,000 pieces/month', 'Vietnam', 'VF-ATH300', 1, 'active', 2100, 134, 4.5, 76, 0),
  (11, 12, 201, 'Classic Slim Fit Denim Jeans Wholesale', 'classic-slim-fit-denim-jeans-wholesale', 'High-quality stretch denim jeans in classic slim fit, available in multiple washes and sizes. Bulk manufacturing with private label capability.', 'https://images.unsplash.com/photo-1542272604-787c3835535d?w=600', '["https://images.unsplash.com/photo-1542272604-787c3835535d?w=600","https://images.unsplash.com/photo-1541099649105-f69ad21f3246?w=600"]', 200, 'piece', 8.90, 14.50, 'USD', '300,000 pieces/month', 'Bangladesh', 'DA-DNM400', 1, 'active', 2870, 198, 4.4, 112, 0),
  (12, 4, 12, 'Turkish Cotton Bath Towel Set Luxury Hotel Quality', 'turkish-cotton-bath-towel-set-luxury', '100% Turkish cotton towels with superior absorbency and softness, used by 5-star hotels worldwide. Available in bulk sets with custom embroidery options.', 'https://images.unsplash.com/photo-1620916566398-39f1143ab7be?w=600', '["https://images.unsplash.com/photo-1620916566398-39f1143ab7be?w=600"]', 50, 'set', 12.50, 22.00, 'USD', '50,000 sets/month', 'Turkey', 'ITM-TWL100', 1, 'active', 1980, 145, 4.8, 98, 1),
  (13, 4, 12, 'Egyptian Cotton Bedding Set 4-Piece Queen/King', 'egyptian-cotton-bedding-set-4piece', 'Luxurious 400 thread count Egyptian cotton bedding sets including fitted sheet, flat sheet and pillowcases. Wrinkle-resistant and hypoallergenic.', 'https://images.unsplash.com/photo-1522771739844-6a9f6d5f14af?w=600', '["https://images.unsplash.com/photo-1522771739844-6a9f6d5f14af?w=600"]', 30, 'set', 18.00, 32.00, 'USD', '30,000 sets/month', 'Turkey', 'ITM-BED200', 1, 'active', 1560, 89, 4.6, 54, 0),
  (14, 5, 10, 'Biodegradable Food Container Set Eco-Friendly Bulk', 'biodegradable-food-container-set-eco', 'Sustainable plant-fiber food containers, microwave-safe and compostable. Perfect for restaurants, food delivery services and eco-conscious brands.', 'https://images.unsplash.com/photo-1610450949065-1f2841536c88?w=600', '["https://images.unsplash.com/photo-1610450949065-1f2841536c88?w=600"]', 5000, 'piece', 0.12, 0.22, 'USD', '5,000,000 pieces/month', 'India', 'MPP-ECO100', 1, 'active', 1340, 67, 4.3, 34, 0),
  (15, 5, 10, 'Custom Injection Molded Plastic Parts Manufacturing', 'custom-injection-molded-plastic-parts', 'Precision injection-molded plastic components manufactured to customer specifications, supporting ABS, PP, PE and custom polymer blends.', 'https://images.unsplash.com/photo-1581093458791-9d42e3c7abb0?w=600', '["https://images.unsplash.com/photo-1581093458791-9d42e3c7abb0?w=600"]', 10000, 'piece', 0.08, 0.45, 'USD', '10,000,000 pieces/month', 'India', 'MPP-INJ500', 0, 'active', 980, 32, 4.2, 18, 0),
  (16, 7, 4, 'CNC Machined Aluminum Precision Parts Custom', 'cnc-machined-aluminum-precision-parts', 'High-tolerance CNC machined aluminum components for automotive, aerospace and industrial applications. Precision to ±0.01mm with full material certification.', 'https://images.unsplash.com/photo-1565043666747-69f6646db940?w=600', '["https://images.unsplash.com/photo-1565043666747-69f6646db940?w=600"]', 500, 'piece', 4.50, 12.00, 'USD', '200,000 pieces/month', 'Germany', 'BPP-CNC100', 0, 'active', 890, 45, 4.9, 28, 1),
  (17, 7, 4, 'Industrial Ball Bearings High Precision ABEC-7', 'industrial-ball-bearings-high-precision', 'German-engineered high precision ball bearings rated ABEC-7, suitable for high-speed industrial machinery, electric motors and robotics applications.', 'https://images.unsplash.com/photo-1591637333184-19aa84b3e01f?w=600', '["https://images.unsplash.com/photo-1591637333184-19aa84b3e01f?w=600"]', 1000, 'piece', 1.20, 3.80, 'USD', '500,000 pieces/month', 'Germany', 'BPP-BRG200', 0, 'active', 670, 38, 4.8, 21, 0),
  (18, 16, 4, 'Automated Packaging Machine for Food Industry', 'automated-packaging-machine-food-industry', 'Fully automated food packaging machine with vertical form-fill-seal technology, capable of 60 bags/minute. Includes installation and training support.', 'https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?w=600', '["https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?w=600"]', 1, 'unit', 8500.00, 15000.00, 'USD', '20 units/month', 'Poland', 'WIM-PKG900', 0, 'active', 340, 8, 4.5, 6, 0),
  (19, 11, 5, 'Organic Vitamin C Serum Private Label Skincare', 'organic-vitamin-c-serum-private-label', 'High-potency 20% Vitamin C serum with hyaluronic acid, formulated in EU-certified labs. Available for private label with custom packaging and formulation.', 'https://images.unsplash.com/photo-1620916566398-39f1143ab7be?w=600', '["https://images.unsplash.com/photo-1620916566398-39f1143ab7be?w=600","https://images.unsplash.com/photo-1571781926291-c477ebfd024b?w=600"]', 500, 'piece', 2.10, 4.80, 'USD', '300,000 pieces/month', 'Spain', 'BBD-SER100', 1, 'active', 3450, 267, 4.7, 189, 1),
  (20, 11, 5, 'Natural Argan Oil Hair Care Set Shampoo Conditioner', 'natural-argan-oil-hair-care-set', 'Sulfate-free hair care set enriched with organic Moroccan argan oil, suitable for all hair types. Private label and custom fragrance options available.', 'https://images.unsplash.com/photo-1556228578-8c89e6adf883?w=600', '["https://images.unsplash.com/photo-1556228578-8c89e6adf883?w=600"]', 300, 'set', 3.50, 6.20, 'USD', '200,000 sets/month', 'Spain', 'BBD-HAIR200', 1, 'active', 2340, 178, 4.6, 112, 0),
  (21, 8, 6, 'Educational STEM Building Blocks Set for Kids', 'educational-stem-building-blocks-kids', 'Safety-certified STEM educational building block set designed to develop problem-solving and creativity skills in children ages 3-12. EN71 & ASTM certified.', 'https://images.unsplash.com/photo-1587654780291-39c9404d746b?w=600', '["https://images.unsplash.com/photo-1587654780291-39c9404d746b?w=600","https://images.unsplash.com/photo-1560421683-6856ea585c78?w=600"]', 200, 'set', 3.20, 5.80, 'USD', '500,000 sets/month', 'China', 'GTG-STEM100', 1, 'active', 4560, 398, 4.8, 245, 1),
  (22, 8, 6, 'Soft Plush Animal Toys Customizable Bulk Order', 'soft-plush-animal-toys-customizable', 'Ultra-soft plush toys available in 50+ animal designs, fully customizable sizes, colors and embroidered branding. CE and EN71 certified for child safety.', 'https://images.unsplash.com/photo-1558877385-81a1c7e67d72?w=600', '["https://images.unsplash.com/photo-1558877385-81a1c7e67d72?w=600"]', 300, 'piece', 1.80, 3.50, 'USD', '1,000,000 pieces/month', 'China', 'GTG-PLUSH200', 1, 'active', 3210, 289, 4.7, 178, 0),
  (23, 8, 6, 'Remote Control Racing Car Toy 1:16 Scale', 'remote-control-racing-car-toy', 'High-speed RC racing car with 2.4GHz remote control, rechargeable battery providing 45 minutes playtime, and durable shock-resistant chassis.', 'https://images.unsplash.com/photo-1594787318286-3d835c1d207f?w=600', '["https://images.unsplash.com/photo-1594787318286-3d835c1d207f?w=600"]', 100, 'piece', 5.50, 9.20, 'USD', '150,000 pieces/month', 'China', 'GTG-RC300', 1, 'active', 2100, 156, 4.5, 89, 0),
  (24, 14, 7, 'Automotive Brake Pad Set Universal Fitment', 'automotive-brake-pad-set-universal', 'High-performance ceramic brake pads compatible with major vehicle makes, offering superior stopping power and reduced brake dust. Meets FMVSS 135 standards.', 'https://images.unsplash.com/photo-1486262715619-67b85e0b08d3?w=600', '["https://images.unsplash.com/photo-1486262715619-67b85e0b08d3?w=600"]', 200, 'set', 4.80, 9.50, 'USD', '300,000 sets/month', 'Mexico', 'MAP-BRK100', 0, 'active', 1230, 67, 4.4, 45, 0),
  (25, 14, 7, 'LED Headlight Bulbs H4 H7 High Brightness', 'led-headlight-bulbs-high-brightness', 'Ultra-bright LED headlight replacement bulbs with 6000K white light, plug-and-play installation, and 50,000-hour lifespan. Universal fitment for most vehicles.', 'https://images.unsplash.com/photo-1503376780353-7e6692767b70?w=600', '["https://images.unsplash.com/photo-1503376780353-7e6692767b70?w=600"]', 500, 'pair', 3.20, 6.50, 'USD', '400,000 pairs/month', 'Mexico', 'MAP-LED200', 1, 'active', 1890, 134, 4.5, 78, 0),
  (26, 18, 8, 'Adjustable Dumbbell Set Home Gym Equipment', 'adjustable-dumbbell-set-home-gym', 'Space-saving adjustable dumbbell set ranging from 5-52.5 lbs per dumbbell, ideal for home gyms and fitness retailers. Quick-lock weight adjustment system.', 'https://images.unsplash.com/photo-1517836357463-d25dfeac3438?w=600', '["https://images.unsplash.com/photo-1517836357463-d25dfeac3438?w=600","https://images.unsplash.com/photo-1584735175315-9d5df23860e6?w=600"]', 50, 'set', 28.00, 45.00, 'USD', '30,000 sets/month', 'Thailand', 'BSE-DMB100', 1, 'active', 2670, 189, 4.7, 134, 1),
  (27, 18, 8, 'Premium Yoga Mat Non-Slip Eco-Friendly TPE', 'premium-yoga-mat-nonslip-eco-friendly', 'Extra-thick 8mm eco-friendly TPE yoga mats with superior grip and cushioning. Available in custom colors and printed designs for retail branding.', 'https://images.unsplash.com/photo-1601925260368-ae2f83cf8b7f?w=600', '["https://images.unsplash.com/photo-1601925260368-ae2f83cf8b7f?w=600"]', 200, 'piece', 2.90, 5.20, 'USD', '200,000 pieces/month', 'Thailand', 'BSE-YOGA200', 1, 'active', 1980, 145, 4.6, 92, 0),
  (28, 18, 8, 'Resistance Bands Set with Door Anchor Fitness Kit', 'resistance-bands-set-fitness-kit', 'Complete resistance band training kit with 5 resistance levels, door anchor, ankle straps and carrying bag. Perfect for home workouts and gyms.', 'https://images.unsplash.com/photo-1598289431512-b97b0917affc?w=600', '["https://images.unsplash.com/photo-1598289431512-b97b0917affc?w=600"]', 300, 'set', 1.60, 3.10, 'USD', '250,000 sets/month', 'Thailand', 'BSE-RES300', 1, 'active', 1450, 98, 4.5, 67, 0),
  (29, 15, 9, 'Certified Diamond Solitaire Ring 18K Gold', 'certified-diamond-solitaire-ring-18k', 'Elegant 18K gold solitaire ring featuring a certified diamond, available in multiple carat weights and ring sizes. GIA-certified stones with authenticity documentation.', 'https://images.unsplash.com/photo-1605100804763-247f67b3557e?w=600', '["https://images.unsplash.com/photo-1605100804763-247f67b3557e?w=600","https://images.unsplash.com/photo-1515562141207-7a88fb7ce338?w=600"]', 10, 'piece', 320.00, 890.00, 'USD', '5,000 pieces/month', 'UAE', 'DJT-RING100', 0, 'active', 780, 23, 4.9, 18, 1),
  (30, 15, 9, 'Gold Chain Necklace 22K Fashion Jewelry Wholesale', 'gold-chain-necklace-22k-wholesale', 'Handcrafted 22K gold chain necklaces in classic and contemporary designs, available for bulk wholesale purchase with hallmark certification.', 'https://images.unsplash.com/photo-1599643478518-a784e5dc4c8f?w=600', '["https://images.unsplash.com/photo-1599643478518-a784e5dc4c8f?w=600"]', 20, 'piece', 180.00, 420.00, 'USD', '3,000 pieces/month', 'UAE', 'DJT-CHAIN200', 0, 'active', 560, 15, 4.8, 12, 0),
  (31, 9, 11, 'Solid Teak Wood Outdoor Dining Table Set', 'solid-teak-wood-outdoor-dining-table', 'Weather-resistant solid teak dining set including table and 6 chairs, hand-finished with natural oil treatment. FSC-certified sustainable wood sourcing.', 'https://images.unsplash.com/photo-1617806118233-18e1de247200?w=600', '["https://images.unsplash.com/photo-1617806118233-18e1de247200?w=600"]', 5, 'set', 450.00, 780.00, 'USD', '2,000 sets/month', 'Indonesia', 'JFW-TABLE100', 0, 'active', 670, 18, 4.7, 14, 0),
  (32, 9, 11, 'Handwoven Rattan Lounge Chair Indoor Outdoor', 'handwoven-rattan-lounge-chair', 'Artisan handwoven natural rattan lounge chairs with weatherproof cushions, perfect for hospitality projects, resorts and residential outdoor spaces.', 'https://images.unsplash.com/photo-1503602642458-232111445657?w=600', '["https://images.unsplash.com/photo-1503602642458-232111445657?w=600"]', 10, 'piece', 85.00, 145.00, 'USD', '5,000 pieces/month', 'Indonesia', 'JFW-CHAIR200', 0, 'active', 540, 12, 4.6, 9, 0),
  (33, 10, 3, 'Stainless Steel Kitchen Cookware Set 10-Piece', 'stainless-steel-kitchen-cookware-set', 'Professional-grade 18/10 stainless steel cookware set including pots, pans and lids. Induction-compatible with tri-ply construction for even heat distribution.', 'https://images.unsplash.com/photo-1584990347449-a75f5cf9f0f9?w=600', '["https://images.unsplash.com/photo-1584990347449-a75f5cf9f0f9?w=600"]', 50, 'set', 32.00, 55.00, 'USD', '50,000 sets/month', 'United States', 'DHG-COOK100', 1, 'active', 1780, 123, 4.7, 89, 0),
  (34, 10, 3, 'Bamboo Storage Organizer Bins Set of 5', 'bamboo-storage-organizer-bins', 'Eco-friendly bamboo storage bins in stackable design, perfect for pantry, closet and office organization. Sustainably sourced and finished with natural oils.', 'https://images.unsplash.com/photo-1594026112284-02bb6f3352fe?w=600', '["https://images.unsplash.com/photo-1594026112284-02bb6f3352fe?w=600"]', 100, 'set', 8.50, 15.00, 'USD', '80,000 sets/month', 'United States', 'DHG-BAMBOO200', 1, 'active', 1230, 89, 4.5, 56, 0),
  (35, 17, 10, 'Kraft Paper Food Boxes Biodegradable Custom Print', 'kraft-paper-food-boxes-biodegradable', 'Compostable kraft paper food boxes suitable for takeout and delivery, available with custom printing for restaurant branding. FDA food-contact approved.', 'https://images.unsplash.com/photo-1607349913338-fca6f7fc42d0?w=600', '["https://images.unsplash.com/photo-1607349913338-fca6f7fc42d0?w=600"]', 5000, 'piece', 0.15, 0.28, 'USD', '3,000,000 pieces/month', 'Brazil', 'SFP-BOX100', 0, 'active', 890, 45, 4.4, 28, 0)`,

  `INSERT OR IGNORE INTO product_price_tiers (product_id, min_qty, max_qty, price) VALUES
  (1, 50, 199, 12.90), (1, 200, 999, 10.50), (1, 1000, NULL, 8.50),
  (2, 100, 499, 9.80), (2, 500, 1999, 7.90), (2, 2000, NULL, 6.20),
  (3, 50, 199, 18.50), (3, 200, 999, 14.20), (3, 1000, NULL, 11.00),
  (8, 100, 499, 4.50), (8, 500, 1999, 3.60), (8, 2000, NULL, 2.80),
  (9, 100, 499, 10.20), (9, 500, 1999, 8.30), (9, 2000, NULL, 6.50),
  (12, 50, 199, 22.00), (12, 200, 999, 17.50), (12, 1000, NULL, 12.50),
  (19, 500, 1999, 4.80), (19, 2000, 9999, 3.20), (19, 10000, NULL, 2.10),
  (21, 200, 999, 5.80), (21, 1000, 4999, 4.50), (21, 5000, NULL, 3.20),
  (26, 50, 199, 45.00), (26, 200, 999, 36.00), (26, 1000, NULL, 28.00)`,

  `INSERT OR IGNORE INTO reviews (product_id, user_id, rating, comment) VALUES
  (1, 1, 5, 'Excellent sound quality and the private label service was seamless. Our brand packaging looked amazing.'),
  (1, 2, 4, 'Great product, fast communication with supplier. Battery life exceeds expectations.'),
  (3, 1, 5, 'Best fitness tracker we have sourced. Customers love the accuracy and app is user friendly.'),
  (8, 2, 5, 'Perfect for our streetwear brand. Cotton quality is premium and printing was crisp.'),
  (19, 1, 5, 'Formulation is excellent, our skincare line has seen amazing repeat customer rates.'),
  (21, 2, 5, 'Kids love these building sets. Safety certifications gave us confidence to sell in EU market.')`,

  `INSERT OR IGNORE INTO rfqs (id, buyer_id, title, category_id, description, quantity, unit, target_price, budget_max, destination_country, deadline, status, quotes_count) VALUES
  (1, 1, 'Looking for Custom Branded Water Bottles - 5000 units', 3, 'We need BPA-free stainless steel water bottles with custom laser engraving for a corporate gifting campaign. Need samples before bulk order.', 5000, 'piece', 3.50, 20000, 'United States', '2026-08-15', 'open', 2),
  (2, 2, 'Sourcing Wireless Phone Chargers for Dropshipping Store', 1, 'Looking for a reliable manufacturer of 15W wireless fast chargers compatible with iPhone and Samsung. Need dropship fulfillment support to US and Canada.', 1000, 'piece', 4.20, 5000, 'Canada', '2026-07-30', 'open', 1),
  (3, 1, 'Bulk Order: Organic Cotton Tote Bags with Custom Print', 12, 'Need eco-friendly organic cotton tote bags for a sustainable retail brand launch, with custom logo printing on both sides.', 10000, 'piece', 1.20, 13000, 'United States', '2026-09-01', 'open', 0)`,

  `INSERT OR IGNORE INTO rfq_quotes (rfq_id, supplier_id, price, lead_time, message) VALUES
  (1, 1, 3.20, '20 days', 'We can produce these with laser engraving, MOQ 3000 units. Free samples available for verified buyers.'),
  (1, 8, 3.80, '15 days', 'High quality stainless steel bottles, we specialize in corporate gifting orders with fast turnaround.'),
  (2, 6, 4.00, '18 days', 'Our wireless chargers meet Qi certification standards. We offer dropship fulfillment via our US warehouse partner.')`,

  `INSERT OR IGNORE INTO conversations (id, buyer_id, seller_user_id, supplier_id, product_id, subject, last_message, buyer_unread, seller_unread) VALUES
  (1, 1, 3, 1, 1, 'Inquiry to Shenzhen Prime Electronics Co., Ltd.', 'Sure, MOQ is 50 units per color and we can ship samples within 5 business days.', 1, 0),
  (2, 2, 3, 1, 3, 'Inquiry to Shenzhen Prime Electronics Co., Ltd.', 'Hi, I would like to know if you support dropshipping to Canada for the Smart Fitness Watch.', 0, 1)`,

  `INSERT OR IGNORE INTO conversation_messages (id, conversation_id, sender_id, body) VALUES
  (1, 1, 1, 'Hi, I am interested in your TWS earbuds for private label. What is the MOQ per color variant?'),
  (2, 1, 3, 'Sure, MOQ is 50 units per color and we can ship samples within 5 business days.'),
  (3, 2, 2, 'Hi, I would like to know if you support dropshipping to Canada for the Smart Fitness Watch.')`,

  `INSERT OR IGNORE INTO store_connections (id, user_id, platform, store_name, store_url, status, last_synced_at, last_sync_result, products_synced_count) VALUES
  (1, 2, 'shopify', 'Dana''s Dropship Demo Store', 'dana-demo-store.myshopify.com', 'error', CURRENT_TIMESTAMP, 'Shopify returned HTTP 401. Check your domain and access token.', 0),
  (2, 2, 'amazon', 'Dana Amazon Seller Account', NULL, 'error', CURRENT_TIMESTAMP, 'Amazon Seller Central integration is coming soon. Amazon SP-API requires OAuth + AWS signing — coming soon. Your connection will be saved but sync is not yet available.', 0)`,

  `INSERT OR IGNORE INTO product_listings (id, product_id, store_connection_id, sync_status, error_message) VALUES
  (1, 3, 1, 'error', 'Shopify returned HTTP 401. Check your domain and access token.')`,

  `INSERT OR IGNORE INTO sourced_products (id, user_id, product_id, notes, status, store_connection_id) VALUES
  (1, 2, 3, 'Great margin potential, add lifestyle photos before listing.', 'imported', 1),
  (2, 2, 21, 'Check EN71 cert docs before importing.', 'saved', NULL),
  (3, 2, 26, NULL, 'saved', NULL)`
]

const initializedDbs = new WeakSet<D1Database>()
const dbInitPromises = new WeakMap<D1Database, Promise<void>>()

export async function ensureDbInitialized(DB: D1Database): Promise<void> {
  if (initializedDbs.has(DB)) return
  let promise = dbInitPromises.get(DB)
  if (!promise) {
    promise = (async () => {
      try {
        const existing = await DB.prepare(
          `SELECT name FROM sqlite_master WHERE type='table' AND name='categories'`
        ).first()

        if (!existing) {
          await DB.batch(SCHEMA_STATEMENTS.map((sql) => DB.prepare(sql)))
          await DB.batch(SEED_STATEMENTS.map((sql) => DB.prepare(sql)))
        } else {
          // Ensure migration 0002 tables/columns exist if only 0001 had run
          await DB.batch(SCHEMA_STATEMENTS.map((sql) => DB.prepare(sql)))
          const { results: cols } = await DB.prepare(`PRAGMA table_info(orders)`).all()
          const colNames = new Set((cols as any[]).map((c) => c.name))
          if (!colNames.has('payment_provider')) {
            await DB.prepare(`ALTER TABLE orders ADD COLUMN payment_provider TEXT`).run()
          }
          if (!colNames.has('payment_ref')) {
            await DB.prepare(`ALTER TABLE orders ADD COLUMN payment_ref TEXT`).run()
          }
          if (!colNames.has('paid_at')) {
            await DB.prepare(`ALTER TABLE orders ADD COLUMN paid_at DATETIME`).run()
          }

          const count = await DB.prepare(`SELECT COUNT(*) as cnt FROM categories`).first<{ cnt: number }>()
          if (!count || count.cnt === 0) {
            await DB.batch(SEED_STATEMENTS.map((sql) => DB.prepare(sql)))
          }
        }
        initializedDbs.add(DB)
      } catch (err) {
        dbInitPromises.delete(DB)
        throw err
      }
    })()
    dbInitPromises.set(DB, promise)
  }
  return promise
}
