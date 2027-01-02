"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FiArrowLeft, FiCheckCircle, FiXCircle } from "react-icons/fi";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  formatCurrency,
  formatDateTime,
  MOVEMENT_ACTION_LABELS,
  ORDER_STATUS_VARIANT,
} from "@/lib/format";
import {
  ORDER_STATUS,
  ORDER_TRANSITIONS,
  TIMELINE_STEPS,
} from "@/lib/order-constants";
import styles from "./order-detail.module.scss";

function makeIdempotencyKey(orderId, action) {
  const rand =
    typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  return `ord:${orderId}:${action}:${rand}`;
}

const ACTION_STYLE = {
  submit: "brand",
  approve: "brand",
  reject: "destructive",
  pack: "brand",
  dispatch: "brand",
  deliver: "brand",
  cancel: "outline",
};

export default function OrderDetailClient({ initialData, role }) {
  const router = useRouter();
  const { order, customer, movements } = initialData;
  const [note, setNote] = useState("");
  const [busyAction, setBusyAction] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const inFlightRef = useRef(false);

  const availableActions = Object.values(ORDER_TRANSITIONS).filter(
    (rule) => rule.from.includes(order.status) && rule.roles.includes(role)
  );

  const isTerminalNegative =
    order.status === ORDER_STATUS.REJECTED ||
    order.status === ORDER_STATUS.CANCELLED;
  const activeStepIdx = TIMELINE_STEPS.indexOf(order.status);

  async function runAction(action) {
    // Immediate client-side double-click guard (server still enforces idempotency + atomic guard)
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setBusyAction(action);
    setError("");
    setNotice("");

    const idempotencyKey = makeIdempotencyKey(order._id, action);

    try {
      const res = await fetch(`/api/orders/${order._id}/transition`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyKey,
        },
        body: JSON.stringify({ action, note }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error?.message || "Order action failed");
      }

      setNote("");
      setNotice(
        json.replayed
          ? `Action already applied (idempotent replay).`
          : `Order moved to ${json.order.status}.`
      );
      router.refresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyAction("");
      inFlightRef.current = false;
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <Link
            href="/orders"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-[#0f766e]"
          >
            <FiArrowLeft size={13} />
            Back to Orders
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-2xl font-bold tracking-tight text-slate-900 font-mono">
              {order.orderNumber}
            </h2>
            <Badge variant={ORDER_STATUS_VARIANT[order.status] || "secondary"}>
              {order.status}
            </Badge>
          </div>
          <p className="text-sm text-slate-600">
            Customer: <strong>{customer?.name || order.customerName}</strong>
            {customer?.city ? ` (${customer.city})` : ""} · Total:{" "}
            <strong>{formatCurrency(order.totalAmount)}</strong>
          </p>
        </div>
      </div>

      {/* Visual Timeline */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle>Order Timeline</CardTitle>
          <CardDescription>
            Draft → Submitted → Approved → Packed → Dispatched → Delivered
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isTerminalNegative ? (
            <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              <FiXCircle size={18} />
              <span>
                This order is <strong>{order.status}</strong>.{" "}
                {order.status === ORDER_STATUS.CANCELLED
                  ? "Any reserved stock was atomically released back to available."
                  : "No stock was reserved."}
              </span>
            </div>
          ) : (
            <ol className={styles.timelineWrap}>
              <div className={styles.trackLine} aria-hidden="true">
                <div
                  className={styles.trackProgress}
                  style={{
                    width: `${
                      activeStepIdx > 0
                        ? (activeStepIdx / (TIMELINE_STEPS.length - 1)) * 100
                        : 0
                    }%`,
                  }}
                />
              </div>
              {TIMELINE_STEPS.map((step, idx) => {
                const isPast = activeStepIdx > idx;
                const isCurrent = activeStepIdx === idx;
                const matched = (order.statusHistory || []).find(
                  (h) => h.status === step
                );
                return (
                  <li key={step} className={styles.stepItem}>
                    <div
                      className={`${styles.stepCircle} ${
                        isPast
                          ? styles.stepCompleted
                          : isCurrent
                          ? styles.stepCurrent
                          : ""
                      }`}
                    >
                      {isPast ? (
                        <FiCheckCircle size={15} />
                      ) : isCurrent ? (
                        <FiCheckCircle size={15} />
                      ) : (
                        idx + 1
                      )}
                    </div>
                    <div>
                      <div
                        className={`${styles.stepLabel} ${
                          isCurrent
                            ? styles.stepLabelCurrent
                            : isPast
                            ? styles.stepLabelDone
                            : ""
                        }`}
                      >
                        {step}
                      </div>
                      {matched?.at && (
                        <div className={styles.stepSub}>
                          {formatDateTime(matched.at).split(",")[0]}
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </CardContent>
      </Card>

      {/* Role-Gated Action Bar */}
      {availableActions.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle>Workflow Actions ({role})</CardTitle>
            <CardDescription>
              Protected by server-side RBAC, MongoDB transactions, and unique
              Idempotency-Key headers.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {error && (
              <div
                className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
                role="alert"
              >
                {error}
              </div>
            )}
            {notice && (
              <div className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
                {notice}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-3">
              <Input
                placeholder="Optional note (e.g. reason for approval/rejection/cancel)"
                className="max-w-sm"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                disabled={Boolean(busyAction)}
              />
              {availableActions.map((rule) => (
                <Button
                  key={rule.action}
                  variant={ACTION_STYLE[rule.action] || "outline"}
                  disabled={Boolean(busyAction)}
                  onClick={() => runAction(rule.action)}
                >
                  {busyAction === rule.action ? "Processing..." : rule.label}
                </Button>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Line Items */}
      <Card>
        <CardHeader>
          <CardTitle>Line Items</CardTitle>
        </CardHeader>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left border-collapse">
            <thead className="bg-slate-50 border-y border-slate-200 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="py-2.5 px-4 font-semibold">Product</th>
                <th className="py-2.5 px-4 font-semibold">Warehouse</th>
                <th className="py-2.5 px-4 font-semibold text-right">Live Avail / Res</th>
                <th className="py-2.5 px-4 font-semibold text-right">Order Qty</th>
                <th className="py-2.5 px-4 font-semibold text-right">Unit Price</th>
                <th className="py-2.5 px-4 font-semibold text-right">Line Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {order.items.map((item) => (
                <tr key={`${item.productId}-${item.warehouseId}`}>
                  <td className="py-3 px-4">
                    <Link
                      href={`/inventory/${item.productId}`}
                      className="font-medium text-slate-900 hover:text-[#0f766e]"
                    >
                      {item.name}
                    </Link>
                    <div className="text-xs font-mono text-slate-500">{item.sku}</div>
                  </td>
                  <td className="py-3 px-4">
                    <span className="font-mono text-xs font-semibold text-slate-700">
                      {item.warehouseCode}
                    </span>
                    <div className="text-xs text-slate-500">{item.warehouseName}</div>
                  </td>
                  <td className="py-3 px-4 text-right text-xs font-mono">
                    <strong>{item.currentAvailable}</strong>
                    <span className="text-slate-400"> / </span>
                    <span className="text-[#0f766e] font-semibold">
                      {item.currentReserved}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right font-semibold">{item.quantity}</td>
                  <td className="py-3 px-4 text-right text-slate-600">
                    {formatCurrency(item.unitPrice)}
                  </td>
                  <td className="py-3 px-4 text-right font-semibold text-slate-900">
                    {formatCurrency(item.lineTotal)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Audit History & Stock Movements */}
      <div className="grid lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Status History</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-3">
              {(order.statusHistory || []).map((entry, idx) => (
                <li
                  key={idx}
                  className="flex items-start justify-between gap-3 border-b border-slate-100 pb-2.5 last:border-0 last:pb-0 text-sm"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <Badge variant={ORDER_STATUS_VARIANT[entry.status] || "secondary"}>
                        {entry.status}
                      </Badge>
                      <span className="font-medium text-slate-800">
                        {entry.actorName}
                      </span>
                      {entry.actorRole && (
                        <span className="text-xs text-slate-500">
                          ({entry.actorRole})
                        </span>
                      )}
                    </div>
                    {entry.note && (
                      <p className="text-xs text-slate-600 mt-1">{entry.note}</p>
                    )}
                  </div>
                  <span className="text-xs text-slate-400 whitespace-nowrap">
                    {formatDateTime(entry.at)}
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Linked Stock Movements</CardTitle>
          </CardHeader>
          <CardContent>
            {movements.length === 0 ? (
              <p className="text-sm text-slate-500">
                No stock movements recorded for this order yet.
              </p>
            ) : (
              <ul className="space-y-3">
                {movements.map((m) => (
                  <li
                    key={m._id}
                    className="flex items-start justify-between gap-3 border-b border-slate-100 pb-2.5 last:border-0 last:pb-0 text-xs"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <Badge variant="outline">
                          {MOVEMENT_ACTION_LABELS[m.action] || m.action}
                        </Badge>
                        <span className="font-mono font-semibold text-slate-700">
                          {m.warehouseCode}
                        </span>
                      </div>
                      <p className="text-slate-600 mt-1">
                        {m.reason} · by {m.actorName}
                      </p>
                    </div>
                    <div className="text-right font-mono whitespace-nowrap">
                      <div>
                        Avail:{" "}
                        <strong
                          className={
                            m.availableDelta < 0
                              ? "text-red-700"
                              : m.availableDelta > 0
                              ? "text-emerald-700"
                              : "text-slate-400"
                          }
                        >
                          {m.availableDelta > 0
                            ? `+${m.availableDelta}`
                            : m.availableDelta}
                        </strong>
                      </div>
                      <div>
                        Res:{" "}
                        <strong
                          className={
                            m.reservedDelta > 0
                              ? "text-[#0f766e]"
                              : m.reservedDelta < 0
                              ? "text-amber-700"
                              : "text-slate-400"
                          }
                        >
                          {m.reservedDelta > 0
                            ? `+${m.reservedDelta}`
                            : m.reservedDelta}
                        </strong>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
