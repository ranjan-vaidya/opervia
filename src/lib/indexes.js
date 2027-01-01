import { COLLECTIONS } from "./collections.js";

/**
 * Creates all required indexes across the 10 Opervia collections.
 * Safe and idempotent to run repeatedly (used by CLI, seed script, and tests).
 * @param {import("mongodb").Db} db
 */
export async function ensureIndexes(db) {
  await Promise.all([
    // companies
    db
      .collection(COLLECTIONS.COMPANIES)
      .createIndex({ slug: 1 }, { unique: true, name: "uniq_company_slug" }),

    // users
    db
      .collection(COLLECTIONS.USERS)
      .createIndex({ email: 1 }, { unique: true, name: "uniq_user_email" }),
    db
      .collection(COLLECTIONS.USERS)
      .createIndex({ companyId: 1, role: 1 }, { name: "idx_users_company_role" }),

    // warehouses
    db
      .collection(COLLECTIONS.WAREHOUSES)
      .createIndex(
        { companyId: 1, code: 1 },
        { unique: true, name: "uniq_warehouse_company_code" }
      ),

    // products
    db
      .collection(COLLECTIONS.PRODUCTS)
      .createIndex(
        { companyId: 1, sku: 1 },
        { unique: true, name: "uniq_product_company_sku" }
      ),
    db
      .collection(COLLECTIONS.PRODUCTS)
      .createIndex(
        { companyId: 1, category: 1, name: 1 },
        { name: "idx_products_company_cat_name" }
      ),
    db
      .collection(COLLECTIONS.PRODUCTS)
      .createIndex(
        { companyId: 1, searchText: 1 },
        { name: "idx_products_company_search" }
      ),

    // stock_balances
    db
      .collection(COLLECTIONS.STOCK_BALANCES)
      .createIndex(
        { companyId: 1, productId: 1, warehouseId: 1 },
        { unique: true, name: "uniq_balance_company_prod_wh" }
      ),
    db
      .collection(COLLECTIONS.STOCK_BALANCES)
      .createIndex(
        { companyId: 1, warehouseId: 1, available: 1 },
        { name: "idx_balance_company_wh_avail" }
      ),

    // stock_movements
    db
      .collection(COLLECTIONS.STOCK_MOVEMENTS)
      .createIndex(
        { companyId: 1, productId: 1, createdAt: -1 },
        { name: "idx_movements_company_prod_date" }
      ),
    db
      .collection(COLLECTIONS.STOCK_MOVEMENTS)
      .createIndex(
        { companyId: 1, createdAt: -1 },
        { name: "idx_movements_company_date" }
      ),

    // customers
    db
      .collection(COLLECTIONS.CUSTOMERS)
      .createIndex(
        { companyId: 1, name: 1 },
        { name: "idx_customers_company_name" }
      ),
    db
      .collection(COLLECTIONS.CUSTOMERS)
      .createIndex(
        { companyId: 1, email: 1 },
        { name: "idx_customers_company_email" }
      ),

    // orders
    db
      .collection(COLLECTIONS.ORDERS)
      .createIndex(
        { companyId: 1, orderNumber: 1 },
        { unique: true, name: "uniq_order_company_number" }
      ),
    db
      .collection(COLLECTIONS.ORDERS)
      .createIndex(
        { companyId: 1, status: 1, createdAt: -1 },
        { name: "idx_orders_company_status_date" }
      ),
    db
      .collection(COLLECTIONS.ORDERS)
      .createIndex(
        { companyId: 1, customerId: 1, createdAt: -1 },
        { name: "idx_orders_company_customer_date" }
      ),
    db
      .collection(COLLECTIONS.ORDERS)
      .createIndex(
        { companyId: 1, totalAmount: -1, status: 1 },
        { name: "idx_orders_company_total_status" }
      ),

    // idempotency_keys
    db
      .collection(COLLECTIONS.IDEMPOTENCY_KEYS)
      .createIndex(
        { companyId: 1, key: 1 },
        { unique: true, name: "uniq_idem_company_key" }
      ),

    // ai_usage_logs
    db
      .collection(COLLECTIONS.AI_USAGE_LOGS)
      .createIndex(
        { companyId: 1, createdAt: -1 },
        { name: "idx_ai_logs_company_date" }
      ),
  ]);
}
