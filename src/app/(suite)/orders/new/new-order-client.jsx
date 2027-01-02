"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FiArrowLeft, FiPlus, FiTrash2 } from "react-icons/fi";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatCurrency } from "@/lib/format";

export default function NewOrderClient({ customers, products, warehouses }) {
  const router = useRouter();
  const [customerId, setCustomerId] = useState(customers[0]?._id || "");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState([
    {
      productId: products[0]?._id || "",
      warehouseId: warehouses[0]?._id || "",
      quantity: 1,
    },
  ]);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const prodMap = new Map(products.map((p) => [p._id, p]));

  function getBalance(productId, warehouseId) {
    const prod = prodMap.get(productId);
    const bal = prod?.balances?.find((b) => b.warehouseId === warehouseId);
    return bal || { available: 0, reserved: 0 };
  }

  function updateLine(idx, patch) {
    setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, ...patch } : l)));
  }

  function addLine() {
    setLines((prev) => [
      ...prev,
      {
        productId: products[0]?._id || "",
        warehouseId: warehouses[0]?._id || "",
        quantity: 1,
      },
    ]);
  }

  function removeLine(idx) {
    setLines((prev) => prev.filter((_, i) => i !== idx));
  }

  const estimatedTotal = lines.reduce((sum, line) => {
    const prod = prodMap.get(line.productId);
    return sum + (prod?.price || 0) * (Number(line.quantity) || 0);
  }, 0);

  async function submitOrder(submitImmediately) {
    setError("");
    setSubmitting(true);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId,
          notes,
          submitImmediately,
          items: lines.map((l) => ({
            productId: l.productId,
            warehouseId: l.warehouseId,
            quantity: Number(l.quantity),
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        const detail = json?.error?.details?.[0]?.message;
        throw new Error(detail || json?.error?.message || "Could not create order");
      }
      router.push(`/orders/${json.order._id}`);
    } catch (err) {
      setError(err.message);
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-5 max-w-4xl mx-auto w-full">
      <div>
        <Link
          href="/orders"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-[#0f766e]"
        >
          <FiArrowLeft size={13} />
          Back to Orders
        </Link>
        <h2 className="text-2xl font-bold tracking-tight text-slate-900 mt-1">
          Create New Order
        </h2>
        <p className="text-sm text-slate-600">
          Prices are verified server-side. Each line binds deterministically to
          one warehouse; stock is reserved only when an Admin approves the order.
        </p>
      </div>

      {error && (
        <div
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
          role="alert"
        >
          {error}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Order Header</CardTitle>
        </CardHeader>
        <CardContent className="grid sm:grid-cols-2 gap-4">
          <div className="space-y-1">
            <Label htmlFor="new-cust">Retail Store Customer</Label>
            <select
              id="new-cust"
              className="flex h-9 w-full rounded-md border border-input bg-white px-3 text-sm"
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
            >
              {customers.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name} ({c.city})
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="new-notes">Notes (optional)</Label>
            <Input
              id="new-notes"
              placeholder="Delivery instructions or reference"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <div>
            <CardTitle>Line Items</CardTitle>
            <CardDescription>
              Combine duplicate (product + warehouse) pairs onto a single line.
            </CardDescription>
          </div>
          <Button variant="outline" size="sm" onClick={addLine}>
            <FiPlus size={14} />
            Add Line
          </Button>
        </CardHeader>
        <CardContent className="space-y-3">
          {lines.map((line, idx) => {
            const prod = prodMap.get(line.productId);
            const bal = getBalance(line.productId, line.warehouseId);
            const isShort = Number(line.quantity) > bal.available;

            return (
              <div
                key={idx}
                className="grid md:grid-cols-12 gap-3 items-end rounded-lg border border-slate-200 bg-slate-50/50 p-3"
              >
                <div className="md:col-span-5 space-y-1">
                  <Label className="text-xs">Product</Label>
                  <select
                    className="flex h-9 w-full rounded-md border border-input bg-white px-2.5 text-sm"
                    value={line.productId}
                    onChange={(e) => updateLine(idx, { productId: e.target.value })}
                  >
                    {products.map((p) => (
                      <option key={p._id} value={p._id}>
                        {p.sku} — {p.name} ({formatCurrency(p.price)})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-3 space-y-1">
                  <Label className="text-xs">Warehouse</Label>
                  <select
                    className="flex h-9 w-full rounded-md border border-input bg-white px-2.5 text-sm"
                    value={line.warehouseId}
                    onChange={(e) =>
                      updateLine(idx, { warehouseId: e.target.value })
                    }
                  >
                    {warehouses.map((w) => {
                      const wb = getBalance(line.productId, w._id);
                      return (
                        <option key={w._id} value={w._id}>
                          {w.code} (Avail: {wb.available})
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div className="md:col-span-2 space-y-1">
                  <Label className="text-xs">Qty</Label>
                  <Input
                    type="number"
                    min="1"
                    step="1"
                    value={line.quantity}
                    onChange={(e) => updateLine(idx, { quantity: e.target.value })}
                  />
                </div>

                <div className="md:col-span-2 flex items-center justify-between gap-2 pb-1">
                  <div className="text-xs">
                    <div className="font-semibold text-slate-900">
                      {formatCurrency((prod?.price || 0) * (Number(line.quantity) || 0))}
                    </div>
                    <div className={isShort ? "text-amber-700 font-medium" : "text-slate-500"}>
                      {isShort ? `Short (${bal.available} avail)` : `Avail: ${bal.available}`}
                    </div>
                  </div>
                  {lines.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeLine(idx)}
                      className="text-slate-400 hover:text-red-600 p-1 cursor-pointer"
                      aria-label="Remove line item"
                    >
                      <FiTrash2 size={15} />
                    </button>
                  )}
                </div>
              </div>
            );
          })}

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 pt-4">
            <div className="text-sm text-slate-600">
              Estimated Total:{" "}
              <span className="text-xl font-bold text-slate-900 ml-1">
                {formatCurrency(estimatedTotal)}
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                disabled={submitting || !customerId}
                onClick={() => submitOrder(false)}
              >
                Save as Draft
              </Button>
              <Button
                variant="brand"
                disabled={submitting || !customerId}
                onClick={() => submitOrder(true)}
              >
                {submitting ? "Creating..." : "Create & Submit"}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
