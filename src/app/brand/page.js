import Link from "next/link";
import { Button } from "@/components/ui/button";

export const metadata = {
  title: "Brand Showcase — Opervia",
};

export default function BrandPlaceholderPage() {
  return (
    <main className="min-h-screen bg-[#fafaf9] flex items-center justify-center px-6">
      <div className="max-w-lg text-center space-y-4">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#0f766e]">
          Coming in PR #4
        </p>
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">
          Public D2C Brand Page
        </h1>
        <p className="text-slate-600">
          This route will showcase our invented premium D2C brand with
          scroll-driven motion, responsive design, and reduced-motion support.
        </p>
        <div className="pt-2">
          <Link href="/">
            <Button variant="outline">Back to Opervia</Button>
          </Link>
        </div>
      </div>
    </main>
  );
}
