"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FiArrowLeft, FiSliders } from "react-icons/fi";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Modal } from "@/components/ui/modal";
import {
  formatCurrency,
  formatDateTime,
  MOVEMENT_ACTION_LABELS,
} from "@/lib/format";

export default function ProductDetailClient({ initialData, role }) {
  const router = useRouter();
  const canAdjust = role === "Admin" || role === "Warehouse";
  const { product, balances, movements } = initialData;

  const [adjustOpen, setAdjustOpen] = useState(false);
  const [form, setForm] = useState({
    warehouseId: balances[0]?.warehouseId || "",
    delta: "",
    reason: "",
  });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleAdjust(e) {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      const res = await fetch("/api/inventory/adjust", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: product._id,
          warehouseId: form.warehouseId,
          delta: Number(form.delta),
          reason: form.reason,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error?.message || "Failed to adjust stock");
      }
      setAdjustOpen(false);
      setForm((f) => ({ ...f, delta: "", reason: "" }));
      router.refresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <Link
            href="/inventory"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-[#0f766e]"
          >
            <FiArrowLeft size={13} />
            Back to Inventory
          </Link>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            {product.name}
          </h2>
          <p className="text-sm text-slate-600">
            SKU: <span className="font-mono font-medium">{product.sku}</span> ·{" "}
            {product.category} · Price:{" "}
            <strong>{formatCurrency(product.price)}</strong> · Reorder level:{" "}
            <strong>{product.reorderLevel}</strong>
          </p>
        </div>

        {canAdjust && (
          <Button variant="brand" size="sm" onClick={() => setAdjustOpen(true)}>
            <FiSliders size={14} />
            Adjust Stock
          </Button>
        )}
      </div>

      {/* Per-warehouse balance cards */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {balances.map((b) => (
          <Card key={b.warehouseId}>
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="text-sm font-semibold">
                  {b.warehouseName}
                </CardTitle>
                <Badge variant={b.isLowStock ? "warning" : "success"}>
                  {b.warehouseCode}
                </Badge>
              </div>
              <CardDescription>{b.city}</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-3 gap-2 pt-2 text-center">
                <div className="rounded-lg bg-slate-50 p-2.5">
                  <div className="text-[11px] uppercase tracking-wide text-slate-500">
                    Available
                  </div>
                  <div className="text-lg font-bold text-slate-900">
                    {b.available}
                  </div>
                </div>
                <div className="rounded-lg bg-[#f0fdfa] p-2.5">
                  <div className="text-[11px] uppercase tracking-wide text-[#0f766e]">
                    Reserved
                  </div>
                  <div className="text-lg font-bold text-[#0f766e]">
                    {b.reserved}
                  </div>
                </div>
                <div className="rounded-lg bg-slate-50 p-2.5">
                  <div className="text-[11px] uppercase tracking-wide text-slate-500">
                    Total
                  </div>
                  <div className="text-lg font-bold text-slate-900">
                    {b.totalStock}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Product stock history */}
      <Card>
        <CardHeader>
          <CardTitle>Stock History Ledger</CardTitle>
          <CardDescription>
            Immutable audit trail recording who changed stock, when, why, and
            by how many units.
          </CardDescription>
        </CardHeader>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left border-collapse">
            <thead className="bg-slate-50 border-y border-slate-200 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="py-2.5 px-4 font-semibold">When</th>
                <th className="py-2.5 px-4 font-semibold">Warehouse</th>
                <th className="py-2.5 px-4 font-semibold">Action</th>
                <th className="py-2.5 px-4 font-semibold">Actor</th>
                <th className="py-2.5 px-4 font-semibold">Reason</th>
                <th className="py-2.5 px-4 font-semibold text-right">Avail Δ</th>
                <th className="py-2.5 px-4 font-semibold text-right">Res Δ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {movements.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500">
                    No stock movements recorded yet.
                  </td>
                </tr>
              ) : (
                movements.map((m) => (
                  <tr key={m._id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                      {formatDateTime(m.createdAt)}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-xs text-slate-700">
                      {m.warehouseCode}
                    </td>
                    <td className="py-2.5 px-4">
                      <Badge variant="outline">
                        {MOVEMENT_ACTION_LABELS[m.action] || m.action}
                      </Badge>
                    </td>
                    <td className="py-2.5 px-4 text-slate-700">
                      {m.actorName || "System"}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600">{m.reason}</td>
                    <td
                      className={`py-2.5 px-4 text-right font-mono font-semibold ${
                        m.availableDelta > 0
                          ? "text-emerald-700"
                          : m.availableDelta < 0
                          ? "text-red-700"
                          : "text-slate-400"
                      }`}
                    >
                      {m.availableDelta > 0 ? `+${m.availableDelta}` : m.availableDelta}
                    </td>
                    <td
                      className={`py-2.5 px-4 text-right font-mono font-semibold ${
                        m.reservedDelta > 0
                          ? "text-[#0f766e]"
                          : m.reservedDelta < 0
                          ? "text-amber-700"
                          : "text-slate-400"
                      }`}
                    >
                      {m.reservedDelta > 0 ? `+${m.reservedDelta}` : m.reservedDelta}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal
        open={adjustOpen}
        onClose={() => setAdjustOpen(false)}
        title={`Adjust Stock — ${product.sku}`}
        description="Cannot reduce available stock below zero."
      >
        <form onSubmit={handleAdjust} className="space-y-4">
          {error && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              {error}
            </div>
          )}
          <div className="space-y-1">
            <Label htmlFor="det-wh">Warehouse</Label>
            <select
              id="det-wh"
              className="flex h-9 w-full rounded-md border border-input bg-white px-3 text-sm"
              value={form.warehouseId}
              onChange={(e) => setForm((f) => ({ ...f, warehouseId: e.target.value }))}
            >
              {balances.map((b) => (
                <option key={b.warehouseId} value={b.warehouseId}>
                  {b.warehouseCode} — {b.warehouseName} (Available: {b.available})
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="det-delta">Quantity Change</Label>
            <Input
              id="det-delta"
              type="number"
              step="1"
              placeholder="+25 or -5"
              value={form.delta}
              onChange={(e) => setForm((f) => ({ ...f, delta: e.target.value }))}
              required
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="det-reason">Reason</Label>
            <Input
              id="det-reason"
              placeholder="Cycle count correction"
              value={form.reason}
              onChange={(e) => setForm((f) => ({ ...f, reason: e.target.value }))}
              required
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setAdjustOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="brand" disabled={saving}>
              {saving ? "Applying..." : "Apply"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
