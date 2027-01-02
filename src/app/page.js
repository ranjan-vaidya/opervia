import Link from "next/link";
import { FiArrowRight, FiBox, FiShield, FiZap } from "react-icons/fi";
import { auth } from "@/auth";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/ui/theme-toggle";

export default async function HomePage() {
  const session = await auth();
  const isLoggedIn = Boolean(session?.user?.id);

  return (
    <main className="opervia-app min-h-screen bg-[#f6f7f9] flex flex-col">
      <header className="border-b border-slate-200 bg-white">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5 font-bold text-slate-900 tracking-tight text-lg">
            <span className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#0f766e] to-[#14b8a6] text-white grid place-items-center text-sm">
              O
            </span>
            Opervia
          </div>
          <div className="flex items-center gap-3">
            <Link href="/brand" className="text-sm font-medium text-slate-600 hover:text-slate-900">
              Brand Page
            </Link>
            <ThemeToggle />
            <Link href={isLoggedIn ? "/suite" : "/login"}>
              <Button variant="brand" size="sm">
                {isLoggedIn ? "Open Suite" : "Sign In"}
                <FiArrowRight size={14} />
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <section className="flex-1 flex items-center">
        <div className="max-w-6xl mx-auto px-6 py-20 grid lg:grid-cols-2 gap-12 items-center">
          <div className="space-y-6">
            <span className="inline-flex items-center px-3 py-1 rounded-full bg-[#ccfbf1] text-[#115e59] text-xs font-semibold tracking-wide uppercase">
              Multi-tenant B2B Operations Suite
            </span>
            <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-slate-900 leading-[1.1]">
              One login. Connected inventory, orders, and stock truth.
            </h1>
            <p className="text-lg text-slate-600 leading-relaxed max-w-xl">
              Opervia connects warehouse inventory and B2B order fulfillment with
              transactional stock reservations, strict company isolation, and
              role-scoped AI insights.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link href={isLoggedIn ? "/suite" : "/login"}>
                <Button variant="brand" size="lg">
                  {isLoggedIn ? "Go to Workspace" : "Sign In to Suite"}
                  <FiArrowRight size={16} />
                </Button>
              </Link>
              <Link href="/brand">
                <Button variant="outline" size="lg">
                  Explore D2C Brand
                </Button>
              </Link>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-2 shadow-xs">
              <FiBox className="text-[#0f766e]" size={22} />
              <h2 className="font-semibold text-slate-900">Atomic Stock Engine</h2>
              <p className="text-sm text-slate-600">
                Approve reserves, dispatch deducts, cancel releases — all inside
                MongoDB transactions with zero negative stock.
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-2 shadow-xs">
              <FiShield className="text-[#0f766e]" size={22} />
              <h2 className="font-semibold text-slate-900">Server-Side RBAC</h2>
              <p className="text-sm text-slate-600">
                Admin, Sales, and Warehouse roles enforced strictly on the server
                with complete tenant isolation.
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-2 shadow-xs sm:col-span-2">
              <FiZap className="text-[#0f766e]" size={22} />
              <h2 className="font-semibold text-slate-900">Live Suite + AI Assistant</h2>
              <p className="text-sm text-slate-600">
                Real-time dashboards and a streaming OpenRouter assistant grounded
                in tenant- and role-scoped MongoDB queries.
              </p>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
