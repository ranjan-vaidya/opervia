import { z } from "zod";
import { ObjectId } from "mongodb";

export const ROLES = Object.freeze({
  ADMIN: "Admin",
  SALES: "Sales",
  WAREHOUSE: "Warehouse",
});

export const ROLE_VALUES = Object.freeze([ROLES.ADMIN, ROLES.SALES, ROLES.WAREHOUSE]);

export const objectIdSchema = z
  .string()
  .trim()
  .refine((val) => ObjectId.isValid(val) && String(new ObjectId(val)) === val, {
    message: "Invalid identifier",
  });

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email("Please enter a valid email address");

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(6, "Password must be at least 6 characters"),
});

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(120).optional().default(""),
});

export const createWarehouseSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .min(2, "Code must be at least 2 characters")
    .max(16, "Code must be at most 16 characters")
    .regex(/^[A-Z0-9-]+$/, "Code may only contain letters, numbers, and hyphens"),
  name: z.string().trim().min(2, "Name is required").max(80),
  city: z.string().trim().min(2, "City is required").max(80),
});

export const createProductSchema = z.object({
  sku: z
    .string()
    .trim()
    .toUpperCase()
    .min(2, "SKU is required")
    .max(40, "SKU is too long")
    .regex(/^[A-Z0-9-_]+$/, "SKU may only contain letters, numbers, hyphens, and underscores"),
  name: z.string().trim().min(2, "Product name is required").max(120),
  category: z.string().trim().min(2, "Category is required").max(60),
  price: z.coerce.number().positive("Price must be greater than 0").max(10_000_000),
  reorderLevel: z.coerce.number().int().min(0, "Reorder level cannot be negative").max(1_000_000),
  initialStock: z
    .array(
      z.object({
        warehouseId: objectIdSchema,
        available: z.coerce.number().int().min(0).max(1_000_000),
      })
    )
    .optional()
    .default([]),
});

export const updateProductSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    category: z.string().trim().min(2).max(60).optional(),
    price: z.coerce.number().positive().max(10_000_000).optional(),
    reorderLevel: z.coerce.number().int().min(0).max(1_000_000).optional(),
    isActive: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one field to update",
  });

export const productQuerySchema = paginationSchema.extend({
  category: z.string().trim().max(60).optional().default(""),
  warehouseId: z.string().trim().optional().default(""),
  lowStock: z
    .union([z.boolean(), z.enum(["true", "false", "1", "0", ""])])
    .optional()
    .transform((v) => v === true || v === "true" || v === "1"),
});

export const stockAdjustmentSchema = z.object({
  productId: objectIdSchema,
  warehouseId: objectIdSchema,
  delta: z.coerce
    .number()
    .int("Quantity adjustment must be a whole number")
    .refine((v) => v !== 0, { message: "Adjustment quantity cannot be zero" })
    .refine((v) => Math.abs(v) <= 1_000_000, {
      message: "Adjustment quantity is too large",
    }),
  reason: z.string().trim().min(3, "Please provide a short reason").max(200),
});

export const stockMovementQuerySchema = paginationSchema.extend({
  productId: z.string().trim().optional().default(""),
  warehouseId: z.string().trim().optional().default(""),
  action: z.string().trim().max(40).optional().default(""),
});

export const createCustomerSchema = z.object({
  name: z.string().trim().min(2, "Store name is required").max(120),
  contactName: z.string().trim().min(2, "Contact name is required").max(100),
  email: emailSchema,
  phone: z.string().trim().min(6, "Phone number is required").max(30),
  city: z.string().trim().min(2, "City is required").max(80),
  address: z.string().trim().min(4, "Address is required").max(240),
});

export const orderItemInputSchema = z.object({
  productId: objectIdSchema,
  warehouseId: objectIdSchema,
  quantity: z.coerce
    .number()
    .int("Quantity must be a whole number")
    .positive("Quantity must be at least 1")
    .max(100_000, "Quantity is too large"),
});

export const createOrderSchema = z
  .object({
    customerId: objectIdSchema,
    items: z
      .array(orderItemInputSchema)
      .min(1, "Add at least one product line")
      .max(50, "Maximum 50 line items per order"),
    notes: z.string().trim().max(400).optional().default(""),
    submitImmediately: z.boolean().optional().default(false),
  })
  .superRefine((data, ctx) => {
    const seen = new Set();
    data.items.forEach((item, index) => {
      const key = `${item.productId}:${item.warehouseId}`;
      if (seen.has(key)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["items", index],
          message:
            "Duplicate product and warehouse line item. Combine quantities on one line.",
        });
      }
      seen.add(key);
    });
  });

export const orderQuerySchema = paginationSchema.extend({
  status: z.string().trim().max(30).optional().default(""),
  customerId: z.string().trim().optional().default(""),
});

export const orderTransitionSchema = z.object({
  action: z.enum([
    "submit",
    "approve",
    "reject",
    "pack",
    "dispatch",
    "deliver",
    "cancel",
  ]),
  note: z.string().trim().max(300).optional().default(""),
});

export const idempotencyKeySchema = z
  .string()
  .trim()
  .min(8, "Idempotency-Key must be at least 8 characters")
  .max(128, "Idempotency-Key must be at most 128 characters")
  .regex(/^[A-Za-z0-9._:-]+$/, "Invalid Idempotency-Key characters");

export const assistantPromptSchema = z.object({
  message: z
    .string()
    .trim()
    .min(2, "Please enter a question")
    .max(500, "Question is too long (max 500 characters)"),
});

/**
 * Escapes special regex characters for safe case-insensitive substring matching.
 * @param {string} value
 * @returns {string}
 */
export function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Validates input against a Zod schema and returns parsed data.
 * @template T
 * @param {z.ZodType<T>} schema
 * @param {unknown} data
 * @returns {T}
 */
export function parseWithSchema(schema, data) {
  return schema.parse(data);
}
