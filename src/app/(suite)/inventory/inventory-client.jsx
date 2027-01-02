"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  FiAlertTriangle,
  FiChevronLeft,
  FiChevronRight,
  FiClock,
  FiPlus,
  FiSearch,
  FiSliders,
} from "react-icons/fi";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Modal } from "@/components/ui/modal";
import { formatCurrency } from "@/lib/format";

export default function InventoryClient({ role }) {
  const searchParams = useSearchParams();
  const canCreateProduct = role === "Admin";
  const canAdjustStock = role === "Admin" || role === "Warehouse";

  const [data, setData] = useState({
    items: [],
    warehouses: [],
    categories: [],
    pagination: { page: 1, limit: 20, total: 0, totalPages: 1 },
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [warehouseId, setWarehouseId] = useState("");
  const [lowStock, setLowStock] = useState(
    () => searchParams.get("lowStock") === "true"
  );
  const [page, setPage] = useState(1);

  const urlLowStock = searchParams.get("lowStock") === "true";
  useEffect(() => {
    const t = setTimeout(() => {
      setLowStock(urlLowStock);
      setPage(1);
    }, 0);
    return () => clearTimeout(t);
  }, [urlLowStock]);

  const [createOpen, setCreateOpen] = useState(false);
  const [createError, setCreateError] = useState("");
  const [creating, setCreating] = useState(false);
  const [newProduct, setNewProduct] = useState({
    sku: "",
    name: "",
    category: "Beverages",
    price: "",
    reorderLevel: "20",
    initialByWh: {},
  });

  const [adjustTarget, setAdjustTarget] = useState(null);
  const [adjustForm, setAdjustForm] = useState({
    warehouseId: "",
    delta: "",
    reason: "",
  });
  const [adjustError, setAdjustError] = useState("");
  const [adjusting, setAdjusting] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [searchInput]);

  const fetchInventory = useCallback(async (signal) => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ page: String(page), limit: "20" });
      if (search) params.set("search", search);
      if (category) params.set("category", category);
      if (warehouseId) params.set("warehouseId", warehouseId);
      if (lowStock) params.set("lowStock", "true");

      const res = await fetch(`/api/products?${params.toString()}`, {
        cache: "no-store",
        signal,
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error?.message || "Failed to load inventory");
      }
      if (!signal?.aborted) {
        setData(json);
      }
    } catch (err) {
      if (err?.name !== "AbortError") {
        setError(err.message);
      }
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, [page, search, category, warehouseId, lowStock]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetchInventory(controller.signal);
    }, 0);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [fetchInventory]);

  async function handleCreateProduct(e) {
    e.preventDefault();
    setCreateError("");
    setCreating(true);
    try {
      const initialStock = data.warehouses
        .map((w) => ({
          warehouseId: w._id,
          available: Number(newProduct.initialByWh[w._id] || 0),
        }))
        .filter((s) => s.available > 0);

      const res = await fetch("/api/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sku: newProduct.sku,
          name: newProduct.name,
          category: newProduct.category,
          price: Number(newProduct.price),
          reorderLevel: Number(newProduct.reorderLevel),
          initialStock,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error?.message || "Could not create product");
      }

      setCreateOpen(false);
      setNewProduct({
        sku: "",
        name: "",
        category: "Beverages",
        price: "",
        reorderLevel: "20",
        initialByWh: {},
      });
      fetchInventory();
    } catch (err) {
      setCreateError(err.message);
    } finally {
      setCreating(false);
    }
  }

  function openAdjust(product) {
    setAdjustTarget(product);
    setAdjustForm({
      warehouseId: warehouseId || data.warehouses[0]?._id || "",
      delta: "",
      reason: "",
    });
    setAdjustError("");
  }

  async function handleAdjustStock(e) {
    e.preventDefault();
    if (!adjustTarget) return;
    setAdjustError("");
    setAdjusting(true);
    try {
      const res = await fetch("/api/inventory/adjust", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: adjustTarget._id,
          warehouseId: adjustForm.warehouseId,
          delta: Number(adjustForm.delta),
          reason: adjustForm.reason,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error?.message || "Stock adjustment failed");
      }
      setAdjustTarget(null);
      fetchInventory();
    } catch (err) {
      setAdjustError(err.message);
    } finally {
      setAdjusting(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900">
            Inventory Catalog
          </h2>
          <p className="text-sm text-slate-600">
            Available and reserved stock tracked separately across{" "}
            {data.warehouses.length || 2} warehouses.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link href="/inventory/movements">
            <Button variant="outline" size="sm">
              <FiClock size={14} />
              Stock History
            </Button>
          </Link>
          {canCreateProduct && (
            <Button
              variant="brand"
              size="sm"
              onClick={() => {
                setCreateError("");
                setCreateOpen(true);
              }}
            >
              <FiPlus size={14} />
              Add Product
            </Button>
          )}
        </div>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="pt-5">
          <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
            <div className="lg:col-span-2 space-y-1">
              <Label htmlFor="inv-search" className="text-xs text-slate-600">
                Search SKU or product name
              </Label>
              <div className="relative">
                <FiSearch
                  size={15}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <Input
                  id="inv-search"
                  placeholder="e.g. APX-0012 or Cold Brew"
                  className="pl-9"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label htmlFor="inv-cat" className="text-xs text-slate-600">
                Category
              </Label>
              <select
                id="inv-cat"
                className="flex h-9 w-full rounded-md border border-input bg-white px-3 text-sm"
                value={category}
                onChange={(e) => {
                  setCategory(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All categories</option>
                {data.categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <Label htmlFor="inv-wh" className="text-xs text-slate-600">
                Warehouse
              </Label>
              <select
                id="inv-wh"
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

            <div className="flex items-center gap-2 h-9">
              <input
                id="inv-low"
                type="checkbox"
                checked={lowStock}
                onChange={(e) => {
                  setLowStock(e.target.checked);
                  setPage(1);
                }}
                className="h-4 w-4 rounded border-slate-300 accent-[#0f766e]"
              />
              <Label htmlFor="inv-low" className="text-xs text-slate-700 cursor-pointer">
                Low stock only
              </Label>
            </div>
          </div>
        </CardContent>
      </Card>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      {/* Table */}
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="py-3 px-4 font-semibold">Product</th>
                <th className="py-3 px-4 font-semibold">Category</th>
                <th className="py-3 px-4 font-semibold text-right">Price</th>
                <th className="py-3 px-4 font-semibold text-right">Reorder</th>
                <th className="py-3 px-4 font-semibold">Warehouse Stock (Avail / Res)</th>
                <th className="py-3 px-4 font-semibold text-right">Total</th>
                <th className="py-3 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500">
                    Loading inventory...
                  </td>
                </tr>
              ) : data.items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500">
                    No products matched your filters.
                  </td>
                </tr>
              ) : (
                data.items.map((item) => (
                  <tr key={item._id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <Link
                        href={`/inventory/${item._id}`}
                        className="font-medium text-slate-900 hover:text-[#0f766e]"
                      >
                        {item.name}
                      </Link>
                      <div className="text-xs font-mono text-slate-500 flex items-center gap-1.5">
                        <span>{item.sku}</span>
                        {item.hasLowStock && (
                          <Badge variant="warning" className="text-[10px] py-0 px-1.5">
                            <FiAlertTriangle size={10} className="mr-1" />
                            Low
                          </Badge>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-600">{item.category}</td>
                    <td className="py-3 px-4 text-right font-medium text-slate-900 whitespace-nowrap">
                      {formatCurrency(item.price)}
                    </td>
                    <td className="py-3 px-4 text-right text-slate-600">
                      {item.reorderLevel}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex flex-wrap gap-1.5">
                        {item.balances.map((b) => (
                          <span
                            key={b.warehouseId}
                            className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs ${
                              b.isLowStock
                                ? "border-amber-200 bg-amber-50 text-amber-900"
                                : "border-slate-200 bg-white text-slate-700"
                            }`}
                          >
                            <span className="font-mono font-semibold text-[11px]">
                              {b.warehouseCode}
                            </span>
                            <span>
                              <strong>{b.available}</strong>
                              <span className="text-slate-400"> / </span>
                              <span className="text-[#0f766e] font-medium">
                                {b.reserved}
                              </span>
                            </span>
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-semibold text-slate-900">
                      {item.totalStock}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {canAdjustStock && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => openAdjust(item)}
                          >
                            <FiSliders size={13} />
                            Adjust
                          </Button>
                        )}
                        <Link href={`/inventory/${item._id}`}>
                          <Button variant="ghost" size="sm">
                            Details
                          </Button>
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 text-xs text-slate-600">
          <span>
            Showing <strong>{data.items.length}</strong> of{" "}
            <strong>{data.pagination.total}</strong> products · Page{" "}
            <strong>{data.pagination.page}</strong> of{" "}
            <strong>{data.pagination.totalPages}</strong>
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

      {/* Add Product Modal (Admin) */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Add Product"
        description="Creates the SKU and initializes stock balance rows across all active warehouses."
      >
        <form onSubmit={handleCreateProduct} className="space-y-4">
          {createError && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              {createError}
            </div>
          )}
          <div className="grid sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label htmlFor="p-sku">SKU</Label>
              <Input
                id="p-sku"
                placeholder="APX-9001"
                value={newProduct.sku}
                onChange={(e) =>
                  setNewProduct((p) => ({ ...p, sku: e.target.value.toUpperCase() }))
                }
                required
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="p-cat">Category</Label>
              <Input
                id="p-cat"
                placeholder="Beverages"
                value={newProduct.category}
                onChange={(e) =>
                  setNewProduct((p) => ({ ...p, category: e.target.value }))
                }
                required
              />
            </div>
          </div>

          <div className="space-y-1">
            <Label htmlFor="p-name">Product Name</Label>
            <Input
              id="p-name"
              placeholder="Signature Cold Brew Pack"
              value={newProduct.name}
              onChange={(e) =>
                setNewProduct((p) => ({ ...p, name: e.target.value }))
              }
              required
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label htmlFor="p-price">Unit Price (INR)</Label>
              <Input
                id="p-price"
                type="number"
                min="1"
                step="0.01"
                value={newProduct.price}
                onChange={(e) =>
                  setNewProduct((p) => ({ ...p, price: e.target.value }))
                }
                required
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="p-reorder">Reorder Level</Label>
              <Input
                id="p-reorder"
                type="number"
                min="0"
                value={newProduct.reorderLevel}
                onChange={(e) =>
                  setNewProduct((p) => ({ ...p, reorderLevel: e.target.value }))
                }
                required
              />
            </div>
          </div>

          {data.warehouses.length > 0 && (
            <div className="space-y-2 border-t border-slate-200 pt-3">
              <p className="text-xs font-semibold text-slate-600 uppercase tracking-wide">
                Opening Stock (Optional)
              </p>
              <div className="grid sm:grid-cols-2 gap-3">
                {data.warehouses.map((wh) => (
                  <div key={wh._id} className="space-y-1">
                    <Label htmlFor={`init-${wh._id}`} className="text-xs">
                      {wh.code} — {wh.name}
                    </Label>
                    <Input
                      id={`init-${wh._id}`}
                      type="number"
                      min="0"
                      placeholder="0"
                      value={newProduct.initialByWh[wh._id] || ""}
                      onChange={(e) =>
                        setNewProduct((p) => ({
                          ...p,
                          initialByWh: { ...p.initialByWh, [wh._id]: e.target.value },
                        }))
                      }
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="brand" disabled={creating}>
              {creating ? "Saving..." : "Create Product"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Adjust Stock Modal (Admin / Warehouse) */}
      <Modal
        open={Boolean(adjustTarget)}
        onClose={() => setAdjustTarget(null)}
        title={`Adjust Stock — ${adjustTarget?.sku || ""}`}
        description="Updates available stock atomically and writes an immutable stock history entry."
      >
        <form onSubmit={handleAdjustStock} className="space-y-4">
          {adjustError && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              {adjustError}
            </div>
          )}
          <div className="space-y-1">
            <Label htmlFor="adj-wh">Warehouse</Label>
            <select
              id="adj-wh"
              className="flex h-9 w-full rounded-md border border-input bg-white px-3 text-sm"
              value={adjustForm.warehouseId}
              onChange={(e) =>
                setAdjustForm((f) => ({ ...f, warehouseId: e.target.value }))
              }
              required
            >
              {data.warehouses.map((wh) => {
                const bal = adjustTarget?.balances?.find(
                  (b) => b.warehouseId === wh._id
                );
                return (
                  <option key={wh._id} value={wh._id}>
                    {wh.code} — {wh.name} (Available: {bal?.available ?? 0}, Reserved:{" "}
                    {bal?.reserved ?? 0})
                  </option>
                );
              })}
            </select>
          </div>

          <div className="space-y-1">
            <Label htmlFor="adj-delta">Quantity Change (+ add / - deduct)</Label>
            <Input
              id="adj-delta"
              type="number"
              step="1"
              placeholder="e.g. 50 or -10"
              value={adjustForm.delta}
              onChange={(e) =>
                setAdjustForm((f) => ({ ...f, delta: e.target.value }))
              }
              required
            />
          </div>

          <div className="space-y-1">
            <Label htmlFor="adj-reason">Reason</Label>
            <Input
              id="adj-reason"
              placeholder="e.g. Supplier restock, damaged goods write-off"
              value={adjustForm.reason}
              onChange={(e) =>
                setAdjustForm((f) => ({ ...f, reason: e.target.value }))
              }
              required
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setAdjustTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="brand" disabled={adjusting}>
              {adjusting ? "Updating..." : "Apply Adjustment"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
