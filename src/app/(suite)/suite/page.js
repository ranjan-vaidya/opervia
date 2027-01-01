import { requireSession } from "@/lib/authz";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export const metadata = {
  title: "Suite Home — Opervia",
};

export default async function SuiteHomePage() {
  const ctx = await requireSession();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            Welcome back, {ctx.name || ctx.email}
          </h2>
          <p className="text-sm text-slate-600">
            Workspace: <strong>{ctx.companyName}</strong> · Role:{" "}
            <strong>{ctx.role}</strong>
          </p>
        </div>
        <Badge variant="brand">Tenant isolated</Badge>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Order Value</CardDescription>
            <CardTitle className="text-2xl">—</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-500">
            Live MongoDB aggregation wired in PR #4
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Pending Orders</CardDescription>
            <CardTitle className="text-2xl">—</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-500">
            Live counts wired in PR #4
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Low-Stock Alerts</CardDescription>
            <CardTitle className="text-2xl">—</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-500">
            Warehouse reorder thresholds in PR #2
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Top Products</CardDescription>
            <CardTitle className="text-2xl">—</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-slate-500">
            Sales ranking wired in PR #4
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Foundation & Auth Active (PR #1)</CardTitle>
          <CardDescription>
            NextAuth v5 JWT sessions, Edge-safe route proxy, server-side RBAC,
            and strict session-derived tenant filtering are active.
          </CardDescription>
        </CardHeader>
        <CardContent className="text-sm text-slate-600">
          Next up: PR #2 adds database indexes, the idempotent seed script (200+
          products, 2,000+ orders), and the Inventory app.
        </CardContent>
      </Card>
    </div>
  );
}
