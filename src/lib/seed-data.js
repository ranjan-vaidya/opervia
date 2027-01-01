import crypto from "crypto";
import bcrypt from "bcryptjs";
import { ObjectId } from "mongodb";
import { COLLECTIONS } from "./collections.js";
import { ensureIndexes } from "./indexes.js";

export const DEMO_PASSWORD = "Opervia@2027";

/**
 * Generates a deterministic ObjectId from a string key so seeding is 100% idempotent.
 * @param {string} key
 * @returns {ObjectId}
 */
export function deterministicId(key) {
  const hash = crypto.createHash("sha1").update(key).digest("hex").slice(0, 24);
  return new ObjectId(hash);
}

/**
 * Simple deterministic PRNG (Mulberry32) so seeded data stays reproducible.
 * @param {number} seed
 */
function createRng(seed) {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TENANT_SPECS = [
  {
    slug: "apex-retail",
    name: "Apex Retail Supply",
    prefix: "APX",
    seed: 101,
    warehouses: [
      { code: "MUM-01", name: "Mumbai Hub", city: "Mumbai" },
      { code: "BLR-01", name: "Bengaluru Hub", city: "Bengaluru" },
    ],
    users: [
      { name: "Aarav Mehta", email: "admin@apexretail.demo", role: "Admin" },
      { name: "Priya Nair", email: "sales@apexretail.demo", role: "Sales" },
      { name: "Rohan Verma", email: "warehouse@apexretail.demo", role: "Warehouse" },
    ],
  },
  {
    slug: "meridian-goods",
    name: "Meridian Goods Co.",
    prefix: "MRD",
    seed: 202,
    warehouses: [
      { code: "DEL-01", name: "Delhi Hub", city: "New Delhi" },
      { code: "PUN-01", name: "Pune Hub", city: "Pune" },
    ],
    users: [
      { name: "Elena Kapoor", email: "admin@meridiangoods.demo", role: "Admin" },
      { name: "Kabir Rao", email: "sales@meridiangoods.demo", role: "Sales" },
      { name: "Dev Sharma", email: "warehouse@meridiangoods.demo", role: "Warehouse" },
    ],
  },
];

const CATEGORIES = [
  { name: "Beverages", nouns: ["Cold Brew", "Matcha Tin", "Oat Milk", "Sparkling Water", "Masala Chai"], minPrice: 120, maxPrice: 950 },
  { name: "Pantry", nouns: ["Extra Virgin Oil", "Raw Honey", "Sea Salt", "Basmati Rice", "Almond Butter"], minPrice: 180, maxPrice: 1600 },
  { name: "Snacks", nouns: ["Roasted Almonds", "Dark Chocolate", "Trail Mix", "Quinoa Chips", "Energy Bites"], minPrice: 90, maxPrice: 680 },
  { name: "Personal Care", nouns: ["Hand Wash", "Face Cleanser", "Lip Balm", "Body Lotion", "Bath Salts"], minPrice: 150, maxPrice: 1200 },
  { name: "Home Care", nouns: ["Dish Liquid", "Laundry Pods", "Surface Spray", "Soy Candle", "Linen Mist"], minPrice: 140, maxPrice: 1100 },
  { name: "Packaging", nouns: ["Kraft Box", "Paper Tote", "Glass Jar", "Mailer Bag", "Tape Roll"], minPrice: 60, maxPrice: 520 },
  { name: "Kitchen", nouns: ["Steel Tumbler", "Pour-Over Cone", "Ceramic Mug", "Tea Strainer", "Storage Canister"], minPrice: 320, maxPrice: 2400 },
  { name: "Accessories", nouns: ["Canvas Apron", "Travel Pouch", "Desk Tray", "Cork Coaster", "Tote Organizer"], minPrice: 220, maxPrice: 1850 },
];

const ADJECTIVES = [
  "Reserve", "Classic", "Organic", "Artisan", "Compact", "Signature",
  "Daily", "Heritage", "Pure", "Prime", "Studio", "Essential",
  "Fresh", "Select", "Core",
];

const STORE_PREFIXES = [
  "Urban", "Metro", "Green", "Corner", "Harbor", "Cedar", "Bazaar", "Market",
  "Prime", "Fresh", "Daily", "North", "South", "East", "West",
];

const STORE_SUFFIXES = [
  "Mart", "Grocers", "Provisions", "Emporium", "Retail", "Pantry",
  "Superstore", "Trading", "Corner", "Supplies",
];

const CITIES = ["Mumbai", "Bengaluru", "Pune", "New Delhi", "Hyderabad", "Chennai", "Ahmedabad", "Jaipur"];

const ORDER_STATUSES = [
  { status: "Draft", weight: 0.08 },
  { status: "Submitted", weight: 0.14 },
  { status: "Approved", weight: 0.12 },
  { status: "Packed", weight: 0.08 },
  { status: "Dispatched", weight: 0.12 },
  { status: "Delivered", weight: 0.34 },
  { status: "Rejected", weight: 0.06 },
  { status: "Cancelled", weight: 0.06 },
];

function pickStatus(rng) {
  const r = rng();
  let acc = 0;
  for (const item of ORDER_STATUSES) {
    acc += item.weight;
    if (r <= acc) return item.status;
  }
  return "Delivered";
}

function buildStatusHistory(status, createdAt, salesId, adminId, warehouseId) {
  const stepMs = 1000 * 60 * 60 * 4;
  const hist = [{ status: "Draft", actorId: salesId, note: "Order created", at: createdAt }];
  const push = (s, actorId, note, step) => {
    hist.push({
      status: s,
      actorId,
      note,
      at: new Date(createdAt.getTime() + stepMs * step),
    });
  };

  if (status === "Draft") return hist;
  push("Submitted", salesId, "Submitted for approval", 1);
  if (status === "Submitted") return hist;
  if (status === "Rejected") {
    push("Rejected", adminId, "Credit review hold", 2);
    return hist;
  }
  push("Approved", adminId, "Approved and stock reserved", 2);
  if (status === "Approved") return hist;
  if (status === "Cancelled") {
    push("Cancelled", adminId, "Cancelled before dispatch; stock released", 3);
    return hist;
  }
  push("Packed", warehouseId, "Packed at warehouse", 3);
  if (status === "Packed") return hist;
  push("Dispatched", warehouseId, "Dispatched; reserved stock deducted", 4);
  if (status === "Dispatched") return hist;
  push("Delivered", warehouseId, "Delivered to retail store", 6);
  return hist;
}

/**
 * Seeds 2 companies, 4 warehouses, 6 test users, 240 products, 60 customers,
 * 2,100 orders, consistent stock balances, and baseline stock movements.
 * Completely idempotent when executed multiple times.
 *
 * @param {import("mongodb").Db} db
 * @param {object} [options]
 * @param {number} [options.productsPerCompany=120]
 * @param {number} [options.customersPerCompany=30]
 * @param {number} [options.ordersPerCompany=1050]
 * @param {boolean} [options.skipIndexes=false]
 */
export async function seedDatabase(
  db,
  {
    productsPerCompany = 120,
    customersPerCompany = 30,
    ordersPerCompany = 1050,
    skipIndexes = false,
  } = {}
) {
  if (!skipIndexes) {
    await ensureIndexes(db);
  }

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const baseNow = new Date("2027-01-01T09:00:00.000Z");

  const summary = [];

  for (const tenant of TENANT_SPECS) {
    const rng = createRng(tenant.seed);
    const companyId = deterministicId(`company:${tenant.slug}`);

    // 1. Company
    await db.collection(COLLECTIONS.COMPANIES).updateOne(
      { _id: companyId },
      {
        $set: {
          name: tenant.name,
          slug: tenant.slug,
          updatedAt: baseNow,
        },
        $setOnInsert: {
          createdAt: baseNow,
        },
      },
      { upsert: true }
    );

    // 2. Users (3 roles per company)
    const userIds = {};
    for (const u of tenant.users) {
      const uid = deterministicId(`user:${u.email}`);
      userIds[u.role] = uid;
      await db.collection(COLLECTIONS.USERS).updateOne(
        { email: u.email },
        {
          $set: {
            companyId,
            name: u.name,
            email: u.email,
            passwordHash,
            role: u.role,
            isActive: true,
            updatedAt: baseNow,
          },
          $setOnInsert: {
            _id: uid,
            createdAt: baseNow,
          },
        },
        { upsert: true }
      );
    }

    // 3. Warehouses (2 per company)
    const warehouseDocs = tenant.warehouses.map((w) => ({
      _id: deterministicId(`wh:${tenant.slug}:${w.code}`),
      companyId,
      code: w.code,
      name: w.name,
      city: w.city,
      isActive: true,
    }));

    await db.collection(COLLECTIONS.WAREHOUSES).bulkWrite(
      warehouseDocs.map((w) => ({
        updateOne: {
          filter: { companyId, code: w.code },
          update: {
            $set: { name: w.name, city: w.city, isActive: true, updatedAt: baseNow },
            $setOnInsert: { _id: w._id, createdAt: baseNow },
          },
          upsert: true,
        },
      })),
      { ordered: false }
    );

    // 4. Products (120 per company = 240 total)
    const productDocs = [];
    for (let i = 0; i < productsPerCompany; i++) {
      const cat = CATEGORIES[i % CATEGORIES.length];
      const noun = cat.nouns[Math.floor(i / CATEGORIES.length) % cat.nouns.length];
      const adj = ADJECTIVES[i % ADJECTIVES.length];
      const skuNum = String(i + 1).padStart(4, "0");
      const sku = `${tenant.prefix}-${skuNum}`;
      const name = `${adj} ${noun} #${i + 1}`;
      const price =
        Math.round((cat.minPrice + rng() * (cat.maxPrice - cat.minPrice)) / 10) * 10;
      const reorderLevel = 15 + Math.floor(rng() * 35);
      const createdAt = new Date(
        baseNow.getTime() - Math.floor(rng() * 150) * 86400000
      );

      productDocs.push({
        _id: deterministicId(`prod:${tenant.slug}:${sku}`),
        companyId,
        sku,
        name,
        category: cat.name,
        price,
        reorderLevel,
        searchText: `${sku} ${name} ${cat.name}`.toLowerCase(),
        isActive: true,
        createdAt,
        updatedAt: baseNow,
      });
    }

    await db.collection(COLLECTIONS.PRODUCTS).bulkWrite(
      productDocs.map((p) => ({
        updateOne: {
          filter: { companyId, sku: p.sku },
          update: {
            $set: {
              name: p.name,
              category: p.category,
              price: p.price,
              reorderLevel: p.reorderLevel,
              searchText: p.searchText,
              isActive: true,
              updatedAt: baseNow,
            },
            $setOnInsert: { _id: p._id, createdAt: p.createdAt },
          },
          upsert: true,
        },
      })),
      { ordered: false }
    );

    // 5. Retail store customers (30 per company)
    const customerDocs = [];
    for (let i = 0; i < customersPerCompany; i++) {
      const city = CITIES[i % CITIES.length];
      const name = `${STORE_PREFIXES[i % STORE_PREFIXES.length]} ${
        STORE_SUFFIXES[Math.floor(i / 2) % STORE_SUFFIXES.length]
      } ${city} ${i + 1}`;
      const email = `store${i + 1}@${tenant.slug}.retail`;
      customerDocs.push({
        _id: deterministicId(`cust:${tenant.slug}:${i + 1}`),
        companyId,
        name,
        contactName: `Store Manager ${i + 1}`,
        email,
        phone: `+91-98${String(10000000 + tenant.seed * 1000 + i).slice(0, 8)}`,
        city,
        address: `${10 + i} Market Road, ${city}`,
        isActive: true,
      });
    }

    await db.collection(COLLECTIONS.CUSTOMERS).bulkWrite(
      customerDocs.map((c) => ({
        updateOne: {
          filter: { _id: c._id },
          update: {
            $set: { ...c, updatedAt: baseNow },
            $setOnInsert: { createdAt: baseNow },
          },
          upsert: true,
        },
      })),
      { ordered: false }
    );

    // 6. Orders (1,050 per company = 2,100 total) + compute active reserved quantities
    const reservedByKey = new Map();
    const orderDocs = [];

    for (let i = 0; i < ordersPerCompany; i++) {
      const orderNumber = `${tenant.prefix}-ORD-${String(i + 1).padStart(5, "0")}`;
      const customer = customerDocs[Math.floor(rng() * customerDocs.length)];
      const status = pickStatus(rng);
      const createdAt = new Date(
        baseNow.getTime() - Math.floor(rng() * 120) * 86400000 - Math.floor(rng() * 43200000)
      );

      // 1 to 4 unique (productId, warehouseId) line items
      const itemCount = 1 + Math.floor(rng() * 4);
      const usedKeys = new Set();
      const items = [];
      let totalAmount = 0;

      for (let j = 0; j < itemCount; j++) {
        const prod = productDocs[Math.floor(rng() * productDocs.length)];
        const wh = warehouseDocs[Math.floor(rng() * warehouseDocs.length)];
        const pairKey = `${prod._id.toHexString()}:${wh._id.toHexString()}`;
        if (usedKeys.has(pairKey)) continue;
        usedKeys.add(pairKey);

        // Occasional larger orders so queries like "pending orders above 50,000" return rich matches
        const isBulkOrder = i % 11 === 0;
        const quantity = isBulkOrder
          ? 20 + Math.floor(rng() * 45)
          : 2 + Math.floor(rng() * 14);

        totalAmount += quantity * prod.price;
        items.push({
          productId: prod._id,
          warehouseId: wh._id,
          sku: prod.sku,
          name: prod.name,
          quantity,
          unitPrice: prod.price,
        });

        if (status === "Approved" || status === "Packed") {
          reservedByKey.set(pairKey, (reservedByKey.get(pairKey) || 0) + quantity);
        }
      }

      // Ensure at least one item
      if (items.length === 0) {
        const prod = productDocs[0];
        const wh = warehouseDocs[0];
        const quantity = 5;
        totalAmount = quantity * prod.price;
        items.push({
          productId: prod._id,
          warehouseId: wh._id,
          sku: prod.sku,
          name: prod.name,
          quantity,
          unitPrice: prod.price,
        });
        if (status === "Approved" || status === "Packed") {
          const pairKey = `${prod._id.toHexString()}:${wh._id.toHexString()}`;
          reservedByKey.set(pairKey, (reservedByKey.get(pairKey) || 0) + quantity);
        }
      }

      const statusHistory = buildStatusHistory(
        status,
        createdAt,
        userIds.Sales,
        userIds.Admin,
        userIds.Warehouse
      );
      const updatedAt = statusHistory[statusHistory.length - 1].at;

      orderDocs.push({
        _id: deterministicId(`order:${tenant.slug}:${orderNumber}`),
        companyId,
        orderNumber,
        customerId: customer._id,
        customerName: customer.name,
        status,
        items,
        totalAmount,
        statusHistory,
        notes: i % 5 === 0 ? "Standard retail replenishment" : "",
        createdBy: userIds.Sales,
        createdAt,
        updatedAt,
      });
    }

    // Batch upsert orders (chunks of 350 for fast Atlas M0 writes)
    for (let start = 0; start < orderDocs.length; start += 350) {
      const chunk = orderDocs.slice(start, start + 350);
      await db.collection(COLLECTIONS.ORDERS).bulkWrite(
        chunk.map((o) => ({
          updateOne: {
            filter: { companyId, orderNumber: o.orderNumber },
            update: {
              $setOnInsert: o,
            },
            upsert: true,
          },
        })),
        { ordered: false }
      );
    }

    // 7. Stock Balances (guarantee reserved >= active Approved+Packed order lines!)
    const balanceOps = [];
    const baselineMovements = [];

    for (let pIdx = 0; pIdx < productDocs.length; pIdx++) {
      const prod = productDocs[pIdx];
      for (const wh of warehouseDocs) {
        const pairKey = `${prod._id.toHexString()}:${wh._id.toHexString()}`;
        const reserved = reservedByKey.get(pairKey) || 0;
        // Intentionally make ~15% of product-warehouse pairs low stock for dashboard/AI insights
        const isLowStock = pIdx % 7 === 0;
        const available = isLowStock
          ? Math.max(0, Math.floor(prod.reorderLevel * (0.2 + rng() * 0.6)))
          : prod.reorderLevel + 20 + Math.floor(rng() * 140);

        const balanceId = deterministicId(`bal:${tenant.slug}:${pairKey}`);
        balanceOps.push({
          updateOne: {
            filter: {
              companyId,
              productId: prod._id,
              warehouseId: wh._id,
            },
            update: {
              $setOnInsert: {
                _id: balanceId,
                companyId,
                productId: prod._id,
                warehouseId: wh._id,
                available,
                reserved,
                updatedAt: baseNow,
              },
            },
            upsert: true,
          },
        });

        baselineMovements.push({
          _id: deterministicId(`mov:init:${tenant.slug}:${pairKey}`),
          companyId,
          productId: prod._id,
          warehouseId: wh._id,
          orderId: null,
          actorId: userIds.Admin,
          actorName: tenant.users[0].name,
          action: "OPENING_STOCK",
          reason: "Initial warehouse stock load",
          availableDelta: available,
          reservedDelta: reserved,
          balanceAfterAvailable: available,
          balanceAfterReserved: reserved,
          createdAt: new Date(baseNow.getTime() - 125 * 86400000),
        });
      }
    }

    await db.collection(COLLECTIONS.STOCK_BALANCES).bulkWrite(balanceOps, {
      ordered: false,
    });

    // Idempotent baseline stock movements using deterministic _id
    await db.collection(COLLECTIONS.STOCK_MOVEMENTS).bulkWrite(
      baselineMovements.map((m) => ({
        updateOne: {
          filter: { _id: m._id },
          update: { $setOnInsert: m },
          upsert: true,
        },
      })),
      { ordered: false }
    );

    summary.push({
      company: tenant.name,
      slug: tenant.slug,
      warehouses: warehouseDocs.length,
      users: tenant.users.length,
      products: productDocs.length,
      customers: customerDocs.length,
      orders: orderDocs.length,
    });
  }

  return summary;
}
