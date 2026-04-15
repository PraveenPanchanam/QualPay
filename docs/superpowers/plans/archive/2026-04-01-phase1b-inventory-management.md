# Phase 1B: Inventory Management — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add inventory cost tracking with receipt scanning (Claude Vision OCR), vendor management, item catalog, purchase logging, and cost analytics dashboards.

**Architecture:** New Sequelize models (Vendor, ItemCatalog, Purchase, PurchaseItem), receipt scanning endpoint that calls Claude Vision API, analytics endpoints for price trends/category spend/vendor comparison. Frontend gets two new screens (Inventory, Cost Analytics) accessible from the Inventory Management module tab.

**Tech Stack:** Node.js/Express, Sequelize/PostgreSQL, Anthropic Claude Vision API (@anthropic-ai/sdk), React/Recharts frontend

**Spec:** `docs/superpowers/specs/2026-04-01-inventory-costing-design.md`

---

### Task 1: Vendor and ItemCatalog Models

**Files:**
- Create: `backend/src/models/Vendor.js`
- Create: `backend/src/models/ItemCatalog.js`
- Modify: `backend/src/models/index.js`

- [ ] **Step 1: Create Vendor model**

```javascript
// backend/src/models/Vendor.js
const { DataTypes } = require('sequelize');
const sequelize = require('../database');

const Vendor = sequelize.define('Vendor', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  tenantId: { type: DataTypes.INTEGER, allowNull: true },
  name: { type: DataTypes.STRING, allowNull: false },
  type: { type: DataTypes.STRING, allowNull: false, defaultValue: 'regular' }, // 'regular' or 'one-off'
  categoryFocus: { type: DataTypes.STRING, allowNull: true },
  contact: { type: DataTypes.STRING, allowNull: true },
  phone: { type: DataTypes.STRING, allowNull: true },
  email: { type: DataTypes.STRING, allowNull: true },
  address: { type: DataTypes.TEXT, allowNull: true },
  notes: { type: DataTypes.TEXT, allowNull: true },
}, { tableName: 'vendors', timestamps: true });

module.exports = Vendor;
```

- [ ] **Step 2: Create ItemCatalog model**

```javascript
// backend/src/models/ItemCatalog.js
const { DataTypes } = require('sequelize');
const sequelize = require('../database');

const ItemCatalog = sequelize.define('ItemCatalog', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  tenantId: { type: DataTypes.INTEGER, allowNull: true },
  name: { type: DataTypes.STRING, allowNull: false },
  category: { type: DataTypes.STRING, allowNull: false }, // produce, meats, dairy, dry_goods, spices, cleaning, disposables, beverages, misc
  defaultUnit: { type: DataTypes.STRING, allowNull: true, defaultValue: 'each' }, // lb, kg, each, case, bag, gallon, oz, bunch
  isNew: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
}, { tableName: 'item_catalog', timestamps: true });

module.exports = ItemCatalog;
```

- [ ] **Step 3: Register in models/index.js with associations**

Add imports and associations:
- Tenant.hasMany(Vendor, { foreignKey: 'tenantId', as: 'vendors' })
- Vendor.belongsTo(Tenant, { foreignKey: 'tenantId', as: 'tenant' })
- Tenant.hasMany(ItemCatalog, { foreignKey: 'tenantId', as: 'items' })
- ItemCatalog.belongsTo(Tenant, { foreignKey: 'tenantId', as: 'tenant' })

Export Vendor and ItemCatalog.

- [ ] **Step 4: Commit**

```bash
git commit -m "feat: add Vendor and ItemCatalog models"
```

---

### Task 2: Purchase and PurchaseItem Models

**Files:**
- Create: `backend/src/models/Purchase.js`
- Create: `backend/src/models/PurchaseItem.js`
- Modify: `backend/src/models/index.js`

- [ ] **Step 1: Create Purchase model**

```javascript
// backend/src/models/Purchase.js
const { DataTypes } = require('sequelize');
const sequelize = require('../database');

const Purchase = sequelize.define('Purchase', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  tenantId: { type: DataTypes.INTEGER, allowNull: true },
  vendorId: { type: DataTypes.INTEGER, allowNull: true },
  purchasedBy: { type: DataTypes.INTEGER, allowNull: true }, // employee id
  date: { type: DataTypes.DATEONLY, allowNull: false },
  receiptImageUrl: { type: DataTypes.STRING, allowNull: true },
  receiptSource: { type: DataTypes.STRING, allowNull: true, defaultValue: 'camera' }, // camera, upload, link
  originalLink: { type: DataTypes.STRING, allowNull: true },
  subtotal: { type: DataTypes.DECIMAL(10, 2), allowNull: true },
  tax: { type: DataTypes.DECIMAL(10, 2), allowNull: true },
  total: { type: DataTypes.DECIMAL(10, 2), allowNull: true },
  paymentMethod: { type: DataTypes.STRING, allowNull: true },
  notes: { type: DataTypes.TEXT, allowNull: true },
}, { tableName: 'purchases', timestamps: true });

module.exports = Purchase;
```

- [ ] **Step 2: Create PurchaseItem model**

```javascript
// backend/src/models/PurchaseItem.js
const { DataTypes } = require('sequelize');
const sequelize = require('../database');

const PurchaseItem = sequelize.define('PurchaseItem', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  purchaseId: { type: DataTypes.INTEGER, allowNull: false },
  itemId: { type: DataTypes.INTEGER, allowNull: true },
  quantity: { type: DataTypes.DECIMAL(10, 3), allowNull: true },
  unit: { type: DataTypes.STRING, allowNull: true },
  unitPrice: { type: DataTypes.DECIMAL(10, 2), allowNull: true },
  totalPrice: { type: DataTypes.DECIMAL(10, 2), allowNull: true },
  rawName: { type: DataTypes.STRING, allowNull: true }, // original name from receipt OCR
}, { tableName: 'purchase_items', timestamps: true });

module.exports = PurchaseItem;
```

- [ ] **Step 3: Register in models/index.js with associations**

Add associations:
- Vendor.hasMany(Purchase, { foreignKey: 'vendorId', as: 'purchases' })
- Purchase.belongsTo(Vendor, { foreignKey: 'vendorId', as: 'vendor' })
- Employee.hasMany(Purchase, { foreignKey: 'purchasedBy', as: 'purchases' })
- Purchase.belongsTo(Employee, { foreignKey: 'purchasedBy', as: 'purchaser' })
- Purchase.hasMany(PurchaseItem, { foreignKey: 'purchaseId', as: 'items', onDelete: 'CASCADE' })
- PurchaseItem.belongsTo(Purchase, { foreignKey: 'purchaseId', as: 'purchase' })
- ItemCatalog.hasMany(PurchaseItem, { foreignKey: 'itemId', as: 'purchaseItems' })
- PurchaseItem.belongsTo(ItemCatalog, { foreignKey: 'itemId', as: 'catalogItem' })
- Tenant.hasMany(Purchase, { foreignKey: 'tenantId', as: 'purchases' })
- Purchase.belongsTo(Tenant, { foreignKey: 'tenantId', as: 'tenant' })

Export Purchase and PurchaseItem.

- [ ] **Step 4: Commit**

```bash
git commit -m "feat: add Purchase and PurchaseItem models"
```

---

### Task 3: Vendor API Routes

**Files:**
- Create: `backend/src/routes/vendors.js`
- Modify: `backend/src/index.js`

- [ ] **Step 1: Create vendors route**

Endpoints:
- `GET /` — list vendors, optional filter by `type` query param, order by name ASC
- `GET /:id` — single vendor with purchases count
- `POST /` — create vendor. Required: name. Defaults: type='regular', tenantId=1
- `PUT /:id` — update vendor fields (name, type, categoryFocus, contact, phone, email, address, notes)
- `DELETE /:id` — delete vendor. Check if vendor has purchases first; if so, return 409 "Cannot delete vendor with existing purchases"

Follow exact same pattern as employees.js route.

- [ ] **Step 2: Mount in index.js**

```javascript
const vendorsRouter = require('./routes/vendors');
app.use('/api/vendors', vendorsRouter);
```

- [ ] **Step 3: Commit**

```bash
git commit -m "feat: add vendors CRUD API"
```

---

### Task 4: Item Catalog API Routes

**Files:**
- Create: `backend/src/routes/items.js`
- Modify: `backend/src/index.js`

- [ ] **Step 1: Create items route**

Endpoints:
- `GET /` — list items. Optional filters: `category`, `search` (case-insensitive name ILIKE). Optional: `isNew=true` to show only new items. Order by name ASC.
- `GET /:id` — single item
- `POST /` — create item. Required: name, category. Defaults: defaultUnit='each', isNew=true, tenantId=1
- `PUT /:id` — update item (name, category, defaultUnit, isNew). Setting isNew=false clears the "new" badge.
- `DELETE /:id` — delete item. Check for purchase_items referencing it first; if so, return 409.
- `GET /categories` — return distinct categories from the item_catalog table (for filter dropdowns)

Use Sequelize Op.iLike for search (import { Op } from 'sequelize').

- [ ] **Step 2: Mount in index.js**

```javascript
const itemsRouter = require('./routes/items');
app.use('/api/items', itemsRouter);
```

- [ ] **Step 3: Commit**

```bash
git commit -m "feat: add item catalog CRUD API"
```

---

### Task 5: Purchases API Routes

**Files:**
- Create: `backend/src/routes/purchases.js`
- Modify: `backend/src/index.js`

- [ ] **Step 1: Create purchases route**

Endpoints:
- `GET /` — list purchases with vendor name (eager load Vendor as 'vendor'). Optional filters: vendorId, date range (startDate, endDate). Order by date DESC. Include item count (use Sequelize literal or include PurchaseItems and count).
- `GET /:id` — single purchase with vendor + all purchase items (eager load PurchaseItem as 'items' with ItemCatalog as 'catalogItem')
- `POST /` — create purchase with line items. Body: { vendorId, date, receiptImageUrl, receiptSource, originalLink, subtotal, tax, total, paymentMethod, notes, items: [{ itemId, quantity, unit, unitPrice, totalPrice, rawName }] }. Create Purchase first, then bulk create PurchaseItems with purchaseId. tenantId defaults to 1.
- `DELETE /:id` — delete purchase (CASCADE deletes items)

- [ ] **Step 2: Mount in index.js**

```javascript
const purchasesRouter = require('./routes/purchases');
app.use('/api/purchases', purchasesRouter);
```

- [ ] **Step 3: Commit**

```bash
git commit -m "feat: add purchases API with line items"
```

---

### Task 6: Receipt Scanning API (Claude Vision OCR)

**Files:**
- Create: `backend/src/routes/receipts.js`
- Modify: `backend/src/index.js`
- Modify: `backend/package.json` (add @anthropic-ai/sdk)

- [ ] **Step 1: Install Anthropic SDK**

Add `@anthropic-ai/sdk` to backend package.json dependencies.

- [ ] **Step 2: Create receipts route**

`POST /api/receipts/scan` — accepts either:
- Multipart form with `image` file field (use multer for file upload, save to /app/receipts/ volume)
- JSON body with `url` field (Google Drive link, Dropbox, or direct image URL)

Flow:
1. If URL provided:
   - For Google Drive links (contains 'drive.google.com'): convert share URL to direct download URL (`https://drive.google.com/uc?export=download&id=FILE_ID`, extract FILE_ID from URL)
   - Fetch the image data as base64
2. If file uploaded: read file as base64
3. Call Claude Vision API:
   ```javascript
   const Anthropic = require('@anthropic-ai/sdk');
   const client = new Anthropic(); // uses ANTHROPIC_API_KEY env var

   const response = await client.messages.create({
     model: 'claude-sonnet-4-20250514',
     max_tokens: 4096,
     messages: [{
       role: 'user',
       content: [
         { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: base64Data } },
         { type: 'text', text: `Extract all information from this receipt. Return a JSON object with:
           {
             "vendor": "store/vendor name",
             "date": "YYYY-MM-DD",
             "items": [{ "name": "item name", "quantity": number, "unit": "unit type (lb, kg, each, etc)", "unitPrice": number, "totalPrice": number }],
             "subtotal": number,
             "tax": number,
             "total": number,
             "paymentMethod": "cash/card/etc or null"
           }
           Return ONLY valid JSON, no markdown or explanation.` }
       ]
     }]
   });
   ```
4. Parse the JSON response
5. Auto-match vendor: case-insensitive search in Vendor table. If no match, create new vendor.
6. Auto-match items: for each item, case-insensitive search in ItemCatalog. If no match, create new item with isNew=true and guessed category.
7. Return the structured data with matched vendor/item IDs for the frontend to review/save.

Response format:
```json
{
  "vendor": { "id": 1, "name": "Costco", "isNew": false },
  "date": "2026-04-01",
  "items": [
    { "name": "Basmati Rice", "quantity": 2, "unit": "bag", "unitPrice": 15.99, "totalPrice": 31.98, "catalogItem": { "id": 5, "name": "Basmati Rice", "isNew": false } },
    { "name": "Tomatoes", "quantity": 5, "unit": "lb", "unitPrice": 2.50, "totalPrice": 12.50, "catalogItem": { "id": null, "name": "Tomatoes", "isNew": true } }
  ],
  "subtotal": 44.48,
  "tax": 3.56,
  "total": 48.04,
  "paymentMethod": "card"
}
```

- [ ] **Step 3: Add multer dependency and static file serving**

Add `multer` to package.json. In index.js, add:
- `app.use('/api/receipts', receiptsRouter);`
- `app.use('/receipts', express.static('/app/receipts'));` for serving uploaded receipt images

- [ ] **Step 4: Commit**

```bash
git commit -m "feat: add receipt scanning API with Claude Vision OCR"
```

---

### Task 7: Analytics API Routes

**Files:**
- Create: `backend/src/routes/analytics.js`
- Modify: `backend/src/index.js`

- [ ] **Step 1: Create analytics route**

Endpoints:

`GET /api/analytics/price-trends?itemId=X` — price history for a specific item:
- Query PurchaseItem where itemId=X, join Purchase for date, order by date ASC
- Return: `[{ date, unitPrice, vendorName }]`
- Optional: `compareVendors=true` — group by vendor

`GET /api/analytics/category-spend?period=monthly` — monthly spend by category:
- Join PurchaseItem -> ItemCatalog for category, PurchaseItem -> Purchase for date
- Group by month + category, sum totalPrice
- Return: `[{ month, category, total }]`

`GET /api/analytics/vendor-spend?period=monthly` — monthly spend by vendor:
- Join Purchase -> Vendor for name
- Group by month + vendor, sum total
- Return: `[{ month, vendorName, total }]`

`GET /api/analytics/prime-cost` — food cost + labor cost vs revenue:
- Get total inventory spend from purchases (sum total)
- Get total payroll from employees (sum monthly pay)
- Return: `{ foodCost, laborCost, primeCost, primeCostPct }` (primeCostPct is placeholder until revenue tracking is added)

Use Sequelize raw queries (sequelize.query) for the aggregation queries — simpler than building complex Sequelize includes for GROUP BY.

- [ ] **Step 2: Mount in index.js**

```javascript
const analyticsRouter = require('./routes/analytics');
app.use('/api/analytics', analyticsRouter);
```

- [ ] **Step 3: Commit**

```bash
git commit -m "feat: add analytics API for price trends, category/vendor spend"
```

---

### Task 8: Frontend — Inventory Screen

**Files:**
- Create: `frontend/src/components/InventoryScreen.jsx`
- Modify: `frontend/src/App.jsx`

- [ ] **Step 1: Create InventoryScreen component**

A tabbed screen with 4 sub-views: **Purchases** (default), **Item Catalog**, **Vendors**, **Scan Receipt**

**Purchases tab:**
- List of recent purchases: date, vendor name, item count, total amount
- Click to expand and see line items
- Filter by vendor dropdown, date range

**Item Catalog tab:**
- Searchable list of all items with category badges
- "New" badge on auto-added items (isNew=true)
- Click to edit name, category, unit, clear isNew flag
- Category filter dropdown

**Vendors tab:**
- Vendor cards: name, type badge (regular/one-off), total purchases count
- Add/edit vendor form

**Scan Receipt tab:**
- 3 input options as large buttons: "Take Photo" (camera), "Upload File" (file input), "Paste Link" (URL input)
- Camera: use `navigator.mediaDevices.getUserMedia()` for PWA camera access, capture photo
- File: standard file input accepting image/* and .pdf
- Link: text input for URL, with a "Scan" button
- After scan: show extracted data preview (vendor, date, items table, totals)
- "Save Purchase" button to submit to POST /api/purchases

Use Card, PageHeader, Table, Badge, StatCard from shared components. Use recharts for any mini-charts.

- [ ] **Step 2: Wire into App.jsx**

Import InventoryScreen. In renderContent, for case 'inventory': return `<InventoryScreen employees={employees} />`

- [ ] **Step 3: Commit**

```bash
git commit -m "feat: add Inventory screen with receipt scanning, items, vendors"
```

---

### Task 9: Frontend — Cost Analytics Screen

**Files:**
- Create: `frontend/src/components/CostAnalyticsScreen.jsx`
- Modify: `frontend/src/App.jsx`

- [ ] **Step 1: Create CostAnalyticsScreen component**

Layout with 4 sections:

**Stat Cards row:**
- Total Spend (this month)
- Avg Purchase
- Top Category
- Vendor Count

**Price Trends section:**
- Item selector dropdown (from /api/items)
- LineChart (recharts) showing unitPrice over time from /api/analytics/price-trends?itemId=X
- Toggle "Compare Vendors" to show multiple lines per vendor
- Alert badges when price spikes >10%

**Category Spend section:**
- PieChart showing % of total spend by category
- BarChart showing monthly spend by category (stacked bars)
- Data from /api/analytics/category-spend?period=monthly

**Vendor Analysis section:**
- BarChart showing monthly spend by vendor
- Table: vendor name, total spend, purchase count, avg purchase
- Data from /api/analytics/vendor-spend?period=monthly

Use recharts (LineChart, PieChart, BarChart, ResponsiveContainer, Tooltip, Legend).
Import COLORS, Card, PageHeader, StatCard, Table, Badge from shared.

- [ ] **Step 2: Wire into App.jsx**

Import CostAnalyticsScreen. In renderContent, for case 'cost_analytics': return `<CostAnalyticsScreen employees={employees} />`

- [ ] **Step 3: Commit**

```bash
git commit -m "feat: add Cost Analytics screen with trends, category spend, vendor analysis"
```

---

### Task 10: Docker Updates and Integration Test

**Files:**
- Modify: `docker-compose.yml`

- [ ] **Step 1: Add ANTHROPIC_API_KEY env var and receipt volume**

In docker-compose.yml backend service, add:
- `ANTHROPIC_API_KEY: ${ANTHROPIC_API_KEY}` environment variable
- `receipt_images:/app/receipts` volume mount

Add `receipt_images:` to the volumes section.

- [ ] **Step 2: Rebuild and verify**

```bash
docker compose down
docker volume rm employeetimerecordingandpay_pgdata
docker compose up -d --build
```

Verify:
- All containers healthy
- Login as admin → module tabs visible
- Click Inventory module → Inventory screen loads
- Click Cost Analytics → Cost Analytics screen loads
- Vendors/Items APIs respond
- Receipt scan endpoint responds (may need ANTHROPIC_API_KEY set)

- [ ] **Step 3: Commit**

```bash
git commit -m "feat: docker config for inventory with receipt storage and API key"
```

---

## Summary

| Task | What it builds | Dependencies |
|---|---|---|
| 1 | Vendor + ItemCatalog models | None |
| 2 | Purchase + PurchaseItem models | Task 1 |
| 3 | Vendors CRUD API | Task 1 |
| 4 | Item Catalog CRUD API | Task 1 |
| 5 | Purchases API with line items | Task 2 |
| 6 | Receipt scanning (Claude Vision OCR) | Task 3, 4, 5 |
| 7 | Analytics API (trends, spend, vendors) | Task 2 |
| 8 | Inventory Screen (frontend) | Task 3, 4, 5, 6 |
| 9 | Cost Analytics Screen (frontend) | Task 7 |
| 10 | Docker updates + integration test | All |
