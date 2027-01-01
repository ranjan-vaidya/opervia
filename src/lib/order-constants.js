export const ORDER_STATUS = Object.freeze({
  DRAFT: "Draft",
  SUBMITTED: "Submitted",
  APPROVED: "Approved",
  PACKED: "Packed",
  DISPATCHED: "Dispatched",
  DELIVERED: "Delivered",
  REJECTED: "Rejected",
  CANCELLED: "Cancelled",
});

export const ORDER_STATUS_VALUES = Object.freeze(Object.values(ORDER_STATUS));

export const TIMELINE_STEPS = Object.freeze([
  ORDER_STATUS.DRAFT,
  ORDER_STATUS.SUBMITTED,
  ORDER_STATUS.APPROVED,
  ORDER_STATUS.PACKED,
  ORDER_STATUS.DISPATCHED,
  ORDER_STATUS.DELIVERED,
]);

/**
 * Authoritative state-machine transition map shared between backend enforcement and UI controls.
 */
export const ORDER_TRANSITIONS = Object.freeze({
  submit: {
    action: "submit",
    label: "Submit Order",
    from: [ORDER_STATUS.DRAFT],
    to: ORDER_STATUS.SUBMITTED,
    roles: ["Admin", "Sales"],
    stockEffect: "NONE",
  },
  approve: {
    action: "approve",
    label: "Approve & Reserve Stock",
    from: [ORDER_STATUS.SUBMITTED],
    to: ORDER_STATUS.APPROVED,
    roles: ["Admin"],
    stockEffect: "RESERVE",
  },
  reject: {
    action: "reject",
    label: "Reject Order",
    from: [ORDER_STATUS.SUBMITTED],
    to: ORDER_STATUS.REJECTED,
    roles: ["Admin"],
    stockEffect: "NONE",
  },
  pack: {
    action: "pack",
    label: "Mark Packed",
    from: [ORDER_STATUS.APPROVED],
    to: ORDER_STATUS.PACKED,
    roles: ["Admin", "Warehouse"],
    stockEffect: "NONE",
  },
  dispatch: {
    action: "dispatch",
    label: "Dispatch & Deduct Stock",
    from: [ORDER_STATUS.PACKED],
    to: ORDER_STATUS.DISPATCHED,
    roles: ["Admin", "Warehouse"],
    stockEffect: "DEDUCT",
  },
  deliver: {
    action: "deliver",
    label: "Mark Delivered",
    from: [ORDER_STATUS.DISPATCHED],
    to: ORDER_STATUS.DELIVERED,
    roles: ["Admin", "Warehouse"],
    stockEffect: "NONE",
  },
  cancel: {
    action: "cancel",
    label: "Cancel Order",
    from: [ORDER_STATUS.APPROVED, ORDER_STATUS.PACKED],
    to: ORDER_STATUS.CANCELLED,
    roles: ["Admin"],
    stockEffect: "RELEASE",
  },
});

export const ORDER_ACTION_VALUES = Object.freeze(Object.keys(ORDER_TRANSITIONS));
