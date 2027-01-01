import { notFound } from "next/navigation";
import { requireSession } from "@/lib/authz";
import { serializeDoc } from "@/lib/serialize";
import { getProductDetail } from "@/services/inventory";
import ProductDetailClient from "./product-detail-client";

export const metadata = {
  title: "Product Detail — Opervia",
};

export default async function ProductDetailPage({ params }) {
  const ctx = await requireSession();
  const { id } = await params;

  let data;
  try {
    data = await getProductDetail(ctx, id);
  } catch (err) {
    if (err?.status === 404 || err?.status === 400) {
      notFound();
    }
    throw err;
  }

  return <ProductDetailClient initialData={serializeDoc(data)} role={ctx.role} />;
}
