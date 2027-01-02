"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  FiChevronLeft,
  FiChevronRight,
  FiPlus,
  FiSearch,
  FiUsers,
} from "react-icons/fi";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Modal } from "@/components/ui/modal";
import { formatCurrency, formatDateTime, ORDER_STATUS_VARIANT } from "@/lib/format";
import { ORDER_STATUS_VALUES } from "@/lib/order-constants";

export default function OrdersClient({ role }) {
  const searchParams = useSearchParams();
  const canCreate = role === "Admin" || role === "Sales";

  const [data, setData] = useState({
    items: [],
    pagination: { page: 1, limit: 20, total: 0, totalPages: 1 },
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState(() => searchParams.get("status") || "");
  const [page, setPage] = useState(1);

  const urlStatus = searchParams.get("status") || "";
  useEffect(() => {
    const t = setTimeout(() => {
      setStatus(urlStatus);
      setPage(1);
    }, 0);
    return () => clearTimeout(t);
  }, [urlStatus]);

  const [customerModalOpen, setCustomerModalOpen] = useState(false);
  const [customerForm, setCustomerForm] = useState({
    name: "",
    contactName: "",
    email: "",
    phone: "",
    city: "",
    address: "",
  });
  const [customerError, setCustomerError] = useState("");
  const [customerSuccess, setCustomerSuccess] = useState("");
  const [savingCustomer, setSavingCustomer] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [searchInput]);

  const fetchOrders = useCallback(async (signal) => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ page: String(page), limit: "20" });
      if (search) params.set("search", search);
      if (status) params.set("status", status);

      const res = await fetch(`/api/orders?${params.toString()}`, {
        cache: "no-store",
        signal,
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error?.message || "Failed to load orders");
      }
      if (!signal?.aborted) setData(json);
    } catch (err) {
      if (err?.name !== "AbortError") setError(err.message);
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [page, search, status]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => fetchOrders(controller.signal), 0);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [fetchOrders]);

  async function handleCreateCustomer(e) {
    e.preventDefault();
    setCustomerError("");
    setCustomerSuccess("");
    setSavingCustomer(true);
    try {
      const res = await fetch("/api/customers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(customerForm),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error?.message || "Could not create customer");
      }
      setCustomerSuccess(`Added retail store "${json.customer.name}".`);
      setCustomerForm({
        name: "",
        contactName: "",
        email: "",
        phone: "",
        city: "",
        address: "",
      });
    } catch (err) {
      setCustomerError(err.message);
    } finally {
      setSavingCustomer(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900">
            Orders
          </h2>
          <p className="text-sm text-slate-600">
            Track retail orders from Draft through Approved, Packed, Dispatched,
            and Delivered.
          </p>
        </div>

        {canCreate && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setCustomerError("");
                setCustomerSuccess("");
                setCustomerModalOpen(true);
              }}
            >
              <FiUsers size={14} />
              Add Customer
            </Button>
            <Link href="/orders/new">
              <Button variant="brand" size="sm">
                <FiPlus size={14} />
                New Order
              </Button>
            </Link>
          </div>
        )}
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="pt-5">
          <div className="grid sm:grid-cols-3 gap-3 items-end">
            <div className="sm:col-span-2 space-y-1">
              <Label htmlFor="ord-search" className="text-xs text-slate-600">
                Search order number or store customer
              </Label>
              <div className="relative">
                <FiSearch
                  size={15}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <Input
                  id="ord-search"
                  placeholder="e.g. APX-ORD-00012 or Urban Mart"
                  className="pl-9"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label htmlFor="ord-status" className="text-xs text-slate-600">
                Status
              </Label>
              <select
                id="ord-status"
                className="flex h-9 w-full rounded-md border border-input bg-white px-3 text-sm"
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All statuses</option>
                {ORDER_STATUS_VALUES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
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
                <th className="py-3 px-4 font-semibold">Order #</th>
                <th className="py-3 px-4 font-semibold">Customer</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold text-right">Items</th>
                <th className="py-3 px-4 font-semibold text-right">Total Value</th>
                <th className="py-3 px-4 font-semibold">Updated</th>
                <th className="py-3 px-4 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500">
                    Loading orders...
                  </td>
                </tr>
              ) : data.items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500">
                    No orders matched your filters.
                  </td>
                </tr>
              ) : (
                data.items.map((o) => (
                  <tr key={o._id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-900">
                      <Link
                        href={`/orders/${o._id}`}
                        className="hover:text-[#0f766e]"
                      >
                        {o.orderNumber}
                      </Link>
                    </td>
                    <td className="py-3 px-4 text-slate-700">{o.customerName}</td>
                    <td className="py-3 px-4">
                      <Badge variant={ORDER_STATUS_VARIANT[o.status] || "secondary"}>
                        {o.status}
                      </Badge>
                    </td>
                    <td className="py-3 px-4 text-right text-slate-600 whitespace-nowrap">
                      {o.itemCount} line{o.itemCount === 1 ? "" : "s"} ({o.totalUnits} u)
                    </td>
                    <td className="py-3 px-4 text-right font-semibold text-slate-900 whitespace-nowrap">
                      {formatCurrency(o.totalAmount)}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-500 whitespace-nowrap">
                      {formatDateTime(o.updatedAt)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <Link href={`/orders/${o._id}`}>
                        <Button variant="outline" size="sm">
                          Open
                        </Button>
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 text-xs text-slate-600">
          <span>
            Showing <strong>{data.items.length}</strong> of{" "}
            <strong>{data.pagination.total}</strong> orders · Page{" "}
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

      {/* Add Customer Modal */}
      <Modal
        open={customerModalOpen}
        onClose={() => setCustomerModalOpen(false)}
        title="Add Retail Store Customer"
        description="Creates a customer account scoped to your company."
      >
        <form onSubmit={handleCreateCustomer} className="space-y-3">
          {customerError && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              {customerError}
            </div>
          )}
          {customerSuccess && (
            <div className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
              {customerSuccess}
            </div>
          )}
          <div className="space-y-1">
            <Label htmlFor="c-name">Store Name</Label>
            <Input
              id="c-name"
              placeholder="Cornerstone Grocers"
              value={customerForm.name}
              onChange={(e) =>
                setCustomerForm((f) => ({ ...f, name: e.target.value }))
              }
              required
            />
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label htmlFor="c-contact">Contact Name</Label>
              <Input
                id="c-contact"
                value={customerForm.contactName}
                onChange={(e) =>
                  setCustomerForm((f) => ({ ...f, contactName: e.target.value }))
                }
                required
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="c-city">City</Label>
              <Input
                id="c-city"
                value={customerForm.city}
                onChange={(e) =>
                  setCustomerForm((f) => ({ ...f, city: e.target.value }))
                }
                required
              />
            </div>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label htmlFor="c-email">Email</Label>
              <Input
                id="c-email"
                type="email"
                value={customerForm.email}
                onChange={(e) =>
                  setCustomerForm((f) => ({ ...f, email: e.target.value }))
                }
                required
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="c-phone">Phone</Label>
              <Input
                id="c-phone"
                value={customerForm.phone}
                onChange={(e) =>
                  setCustomerForm((f) => ({ ...f, phone: e.target.value }))
                }
                required
              />
            </div>
          </div>
          <div className="space-y-1">
            <Label htmlFor="c-addr">Address</Label>
            <Input
              id="c-addr"
              value={customerForm.address}
              onChange={(e) =>
                setCustomerForm((f) => ({ ...f, address: e.target.value }))
              }
              required
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setCustomerModalOpen(false)}>
              Close
            </Button>
            <Button type="submit" variant="brand" disabled={savingCustomer}>
              {savingCustomer ? "Saving..." : "Save Customer"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
