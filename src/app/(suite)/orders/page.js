import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata = { title: "Orders — Opervia" };

export default function OrdersPlaceholderPage() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Orders App</CardTitle>
        <CardDescription>
          Scheduled for PR #3 (feat/orders-stock-engine): retail customers,
          multi-product orders, timeline, and transactional stock engine.
        </CardDescription>
      </CardHeader>
      <CardContent className="text-sm text-slate-600">
        Route shell is active and protected by server-side session checks.
      </CardContent>
    </Card>
  );
}
