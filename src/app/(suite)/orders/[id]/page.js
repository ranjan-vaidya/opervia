import { notFound } from "next/navigation";
import { requireSession } from "@/lib/authz";
import { serializeDoc } from "@/lib/serialize";
import { getOrderDetail } from "@/services/orders";
import OrderDetailClient from "./order-detail-client";

export const metadata = {
  title: "Order Detail — Opervia",
};

export default async function OrderDetailPage({ params }) {
  const ctx = await requireSession();
  const { id } = await params;

  let data;
  try {
    data = await getOrderDetail(ctx, id);
  } catch (err) {
    if (err?.status === 404 || err?.status === 400) {
      notFound();
    }
    throw err;
  }

  return <OrderDetailClient initialData={serializeDoc(data)} role={ctx.role} />;
}
