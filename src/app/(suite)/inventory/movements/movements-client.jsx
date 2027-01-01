"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { FiArrowLeft, FiChevronLeft, FiChevronRight } from "react-icons/fi";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { formatDateTime, MOVEMENT_ACTION_LABELS } from "@/lib/format";

export default function MovementsClient() {
  const [data, setData] = useState({
    items: [],
    warehouses: [],
    pagination: { page: 1, limit: 25, total: 0, totalPages: 1 },
  });
  const [loading, setLoading] = useState(true);
  const [warehouseId, setWarehouseId] = useState("");
  const [action, setAction] = useState("");
  const [page, setPage] = useState(1);

  const load = useCallback(async (signal) => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: "25" });
      if (warehouseId) params.set("warehouseId", warehouseId);
      if (action) params.set("action", action);
      const res = await fetch(`/api/inventory/movements?${params.toString()}`, {
        cache: "no-store",
        signal,
      });
      const json = await res.json();
      if (res.ok && !signal?.aborted) setData(json);
    } catch (err) {
      if (err?.name !== "AbortError") {
        console.error(err);
      }
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [page, warehouseId, action]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      load(controller.signal);
    }, 0);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [load]);

  return (
    <div className="space-y-5">
      <div>
        <Link
          href="/inventory"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-[#0f766e]"
        >
          <FiArrowLeft size={13} />
          Back to Inventory
        </Link>
        <h2 className="text-xl font-bold tracking-tight text-slate-900 mt-1">
          Stock Movement Ledger
        </h2>
        <p className="text-sm text-slate-600">
          Every stock change across warehouses — actor, timestamp, reason, and deltas.
        </p>
      </div>

      <Card>
        <CardContent className="pt-5">
          <div className="grid sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <Label htmlFor="mov-wh" className="text-xs text-slate-600">
                Warehouse
              </Label>
              <select
                id="mov-wh"
                className="flex h-9 w-full rounded-md border border-input bg-white px-3 text-sm"
                value={warehouseId}
                onChange={(e) => {
                  setWarehouseId(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All warehouses</option>
                {data.warehouses.map((wh) => (
                  <option key={wh._id} value={wh._id}>
                    {wh.code} — {wh.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="mov-action" className="text-xs text-slate-600">
                Action
              </Label>
              <select
                id="mov-action"
                className="flex h-9 w-full rounded-md border border-input bg-white px-3 text-sm"
                value={action}
                onChange={(e) => {
                  setAction(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All actions</option>
                {Object.entries(MOVEMENT_ACTION_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="py-3 px-4 font-semibold">Timestamp</th>
                <th className="py-3 px-4 font-semibold">Product</th>
                <th className="py-3 px-4 font-semibold">Warehouse</th>
                <th className="py-3 px-4 font-semibold">Action</th>
                <th className="py-3 px-4 font-semibold">Actor</th>
                <th className="py-3 px-4 font-semibold">Reason</th>
                <th className="py-3 px-4 font-semibold text-right">Avail Δ</th>
                <th className="py-3 px-4 font-semibold text-right">Res Δ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-500">
                    Loading ledger...
                  </td>
                </tr>
              ) : data.items.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-500">
                    No movements matched your filters.
                  </td>
                </tr>
              ) : (
                data.items.map((m) => (
                  <tr key={m._id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                      {formatDateTime(m.createdAt)}
                    </td>
                    <td className="py-3 px-4">
                      <Link
                        href={`/inventory/${m.productId}`}
                        className="font-medium text-slate-900 hover:text-[#0f766e]"
                      >
                        {m.productName || m.sku}
                      </Link>
                      <div className="text-xs font-mono text-slate-500">{m.sku}</div>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-700">
                      {m.warehouseCode}
                    </td>
                    <td className="py-3 px-4">
                      <Badge variant="outline">
                        {MOVEMENT_ACTION_LABELS[m.action] || m.action}
                      </Badge>
                    </td>
                    <td className="py-3 px-4 text-slate-700">{m.actorName}</td>
                    <td className="py-3 px-4 text-slate-600">{m.reason}</td>
                    <td
                      className={`py-3 px-4 text-right font-mono font-semibold ${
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
                      className={`py-3 px-4 text-right font-mono font-semibold ${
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

        <div className="flex items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 text-xs text-slate-600">
          <span>
            Page <strong>{data.pagination.page}</strong> of{" "}
            <strong>{data.pagination.totalPages}</strong> ({data.pagination.total}{" "}
            events)
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <FiChevronLeft size={14} />
              Prev
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= data.pagination.totalPages || loading}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
              <FiChevronRight size={14} />
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
