import { requireSession } from "@/lib/authz";
import OrdersClient from "./orders-client";

export const metadata = {
  title: "Orders — Opervia",
};

export default async function OrdersPage() {
  const ctx = await requireSession();
  return <OrdersClient role={ctx.role} />;
}
