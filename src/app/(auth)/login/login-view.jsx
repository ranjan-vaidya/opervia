"use client";

import { motion, MotionConfig } from "framer-motion";
import { OperviaLogo } from "@/components/ui/opervia-logo";
import Link from "next/link";
import { FiArrowUpRight } from "react-icons/fi";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import styles from "./login.module.scss";

const SILK_EASE = [0.22, 1, 0.36, 1];

export default function LoginView({ children }) {
  return (
    <MotionConfig reducedMotion="user">
      <div className={`opervia-app ${styles.page}`}>
        {/* Low-key Studio Brand Panel */}
        <aside className={styles.aside}>
          <div className={styles.glowA} aria-hidden="true" />
          <div className={styles.glowB} aria-hidden="true" />
          <div className={styles.gridOverlay} aria-hidden="true" />

          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, ease: SILK_EASE }}
          >
            <Link href="/" className={styles.brandMark}>
              <OperviaLogo size={34} />
            </Link>
          </motion.div>

          <motion.div
            className={styles.asideBody}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.08, ease: SILK_EASE }}
          >
            <div className={styles.eyebrow}>
              <span className={styles.eyebrowDot} />
              Multi-tenant Retail Operations
            </div>
            <h1 className={styles.asideTitle}>
              Inventory and orders, locked in atomic truth.
            </h1>
            <p className={styles.asideText}>
              One workspace uniting warehouse stock balances, retail order
              fulfillment, transactional reservations, and role-scoped AI
              operations intelligence.
            </p>

            <div className={styles.statStrip}>
              <div className={styles.statCard}>
                <div className={styles.statValue}>ACID</div>
                <div className={styles.statLabel}>MongoDB txns</div>
              </div>
              <div className={styles.statCard}>
                <div className={styles.statValue}>3 Roles</div>
                <div className={styles.statLabel}>Server RBAC</div>
              </div>
              <div className={styles.statCard}>
                <div className={styles.statValue}>Isolated</div>
                <div className={styles.statLabel}>Multi-tenant</div>
              </div>
            </div>
          </motion.div>

          <motion.div
            className={styles.asideFooter}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.7, delay: 0.2 }}
          >
            <span>Opervia Suite · B2B Supply Chain Platform</span>
            <Link href="/brand" className={`${styles.brandShowcaseLink} inline-flex items-center gap-1`}>
              KOVA Showcase
              <FiArrowUpRight size={13} />
            </Link>
          </motion.div>
        </aside>

        {/* Auth Form Side */}
        <main className={styles.formWrap}>
          <div className="absolute top-5 right-5">
            <ThemeToggle />
          </div>

          <Link href="/" className={`${styles.mobileBrand} text-lg text-slate-900`}>
            <OperviaLogo size={32} />
          </Link>

          <motion.div
            className={styles.cardWrap}
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.75, delay: 0.06, ease: SILK_EASE }}
          >
            <Card className={styles.loginCard}>
              <CardHeader className="pb-4">
                <CardTitle className="text-xl tracking-tight">
                  Sign in to Opervia
                </CardTitle>
                <CardDescription>
                  Use your company credentials to access your workspace.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-5">
                {children}

                <div className="border-t border-slate-200 pt-4">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500 mb-1.5">
                    Protected Workspace
                  </p>
                  <p className={styles.footerNote}>
                    Access is scoped server-side to your company and assigned
                    role (<strong>Admin</strong>, <strong>Sales</strong>, or{" "}
                    <strong>Warehouse</strong>).
                  </p>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        </main>
      </div>
    </MotionConfig>
  );
}
