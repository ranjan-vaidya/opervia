import { requireSession } from "@/lib/authz";
import InventoryClient from "./inventory-client";

export const metadata = {
  title: "Inventory — Opervia",
};

export default async function InventoryPage() {
  const ctx = await requireSession();
  return <InventoryClient role={ctx.role} />;
}
