import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import LoginForm from "./login-form";
import styles from "./login.module.scss";

export const metadata = {
  title: "Sign In — Opervia",
};

export default async function LoginPage() {
  const session = await auth();
  if (session?.user?.id) {
    redirect("/suite");
  }

  return (
    <div className={`opervia-app ${styles.page}`}>
      <aside className={styles.aside}>
        <Link href="/" className={styles.brandMark}>
          <span className={styles.brandDot}>O</span>
          <span>Opervia</span>
        </Link>

        <div className={styles.asideBody}>
          <h1 className={styles.asideTitle}>
            Connected inventory and order operations, built for strict accuracy.
          </h1>
          <p className={styles.asideText}>
            Sign in once to access Inventory, Orders, your live suite dashboard,
            and the tenant-scoped AI assistant. Permissions and company data
            boundaries are enforced on every server request.
          </p>
        </div>

        <div className={styles.asideFooter}>
          Opervia Retail Operations Suite · Multi-tenant Workspace
        </div>
      </aside>

      <main className={`${styles.formWrap} relative`}>
        <div className="absolute top-5 right-5">
          <ThemeToggle />
        </div>
        <div className={styles.card}>
          <Card>
            <CardHeader>
              <CardTitle className="text-xl">Sign in to Opervia</CardTitle>
              <CardDescription>
                Use your company account to access your workspace.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <Suspense fallback={<div className="text-sm text-slate-500">Loading form...</div>}>
                <LoginForm />
              </Suspense>

              <div className="border-t border-slate-200 pt-4 space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Roles & Tenancy
                </p>
                <div className={styles.hintGrid}>
                  <span>
                    Seeded test accounts for both companies (<strong>Admin</strong>,{" "}
                    <strong>Sales</strong>, <strong>Warehouse</strong>) are added in
                    PR #2 and documented in <code>README.md</code>.
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}
