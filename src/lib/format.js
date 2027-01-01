/**
 * Formats a number as INR currency string (e.g., ₹12,500).
 * @param {number} value
 * @returns {string}
 */
export function formatCurrency(value) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number(value) || 0);
}

/**
 * Formats an ISO date string into a concise readable timestamp.
 * @param {string | Date} value
 * @returns {string}
 */
export function formatDateTime(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export function formatShortDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
  }).format(date);
}

export const MOVEMENT_ACTION_LABELS = Object.freeze({
  OPENING_STOCK: "Opening Stock",
  MANUAL_ADJUSTMENT: "Manual Adjustment",
  ORDER_RESERVE: "Order Reserved",
  ORDER_DISPATCH: "Order Dispatched",
  ORDER_RELEASE: "Reservation Released",
});

export const ORDER_STATUS_VARIANT = Object.freeze({
  Draft: "secondary",
  Submitted: "warning",
  Approved: "brand",
  Packed: "brand",
  Dispatched: "default",
  Delivered: "success",
  Rejected: "danger",
  Cancelled: "danger",
});
