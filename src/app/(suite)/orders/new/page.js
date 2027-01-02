import { requireRole, ROLES } from "@/lib/authz";
import { serializeDoc } from "@/lib/serialize";
import { listCustomers } from "@/services/customers";
import { listInventory } from "@/services/inventory";
import NewOrderClient from "./new-order-client";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "New Order — Opervia",
};

export default async function NewOrderPage() {
  const ctx = await requireRole([ROLES.ADMIN, ROLES.SALES]);
  const [customers, inventory] = await Promise.all([
    listCustomers(ctx, { limit: 200 }),
    listInventory(ctx, {
      page: 1,
      limit: 500,
      search: "",
      category: "",
      warehouseId: "",
      lowStock: false,
    }),
  ]);

  return (
    <NewOrderClient
      customers={serializeDoc(customers)}
      products={serializeDoc(inventory.items)}
      warehouses={serializeDoc(inventory.warehouses)}
    />
  );
}
