import { Suspense } from "react";
import { requireSession } from "@/lib/authz";
import OrdersClient from "./orders-client";

export const metadata = {
  title: "Orders — Opervia",
};

export default async function OrdersPage() {
  const ctx = await requireSession();
  return (
    <Suspense fallback={<div className="text-sm text-slate-500">Loading orders...</div>}>
      <OrdersClient role={ctx.role} />
    </Suspense>
  );
}
