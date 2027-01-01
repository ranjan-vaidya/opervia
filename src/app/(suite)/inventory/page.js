import { Suspense } from "react";
import { requireSession } from "@/lib/authz";
import InventoryClient from "./inventory-client";

export const metadata = {
  title: "Inventory — Opervia",
};

export default async function InventoryPage() {
  const ctx = await requireSession();
  return (
    <Suspense fallback={<div className="text-sm text-slate-500">Loading inventory...</div>}>
      <InventoryClient role={ctx.role} />
    </Suspense>
  );
}
