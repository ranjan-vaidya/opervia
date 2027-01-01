"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import {
  FiBox,
  FiGrid,
  FiHome,
  FiLogOut,
  FiMenu,
  FiMessageSquare,
  FiShoppingCart,
  FiExternalLink,
  FiX,
} from "react-icons/fi";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import styles from "./suite-shell.module.scss";

const NAV_ITEMS = [
  { href: "/suite", label: "Suite Home", icon: FiHome, desc: "Live overview" },
  { href: "/inventory", label: "Inventory", icon: FiBox, desc: "Stock & hubs" },
  { href: "/orders", label: "Orders", icon: FiShoppingCart, desc: "Lifecycle" },
  { href: "/assistant", label: "AI Assistant", icon: FiMessageSquare, desc: "DB insights" },
];

const ROLE_BADGE_VARIANT = {
  Admin: "brand",
  Sales: "warning",
  Warehouse: "secondary",
};

export default function SuiteShell({ user, children }) {
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [switcherOpen, setSwitcherOpen] = useState(false);

  const isActive = (href) =>
    pathname === href || (href !== "/suite" && pathname.startsWith(`${href}/`));

  const activeNav = NAV_ITEMS.find((item) => isActive(item.href)) || NAV_ITEMS[0];

  return (
    <div className={styles.shell}>
      {sidebarOpen && (
        <div
          className={styles.backdrop}
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside className={`${styles.sidebar} ${sidebarOpen ? styles.sidebarOpen : ""}`}>
        <div className={styles.brandRow}>
          <Link href="/suite" className={styles.brandMark} onClick={() => setSidebarOpen(false)}>
            <span className={styles.brandDot}>O</span>
            <span>Opervia</span>
          </Link>
          <button
            type="button"
            className={styles.menuBtn}
            style={{ borderColor: "#334155", color: "#cbd5e1" }}
            onClick={() => setSidebarOpen(false)}
            aria-label="Close navigation"
          >
            <FiX size={16} />
          </button>
        </div>

        <div className={styles.companyPill}>
          <div className={styles.companyLabel}>Active Company</div>
          <div className={styles.companyName}>{user.companyName || "Workspace"}</div>
        </div>

        <nav className={styles.nav} aria-label="Suite navigation">
          <div className={styles.navSection}>Apps</div>
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setSidebarOpen(false)}
                className={`${styles.navLink} ${isActive(item.href) ? styles.navLinkActive : ""}`}
              >
                <Icon size={17} />
                <span>{item.label}</span>
              </Link>
            );
          })}

          <div className={styles.navSection}>Public</div>
          <Link href="/brand" className={styles.navLink} onClick={() => setSidebarOpen(false)}>
            <FiExternalLink size={16} />
            <span>D2C Brand Page</span>
          </Link>
        </nav>

        <div className={styles.sidebarFooter}>
          <div className={styles.userRow}>
            <span className={styles.userName}>{user.name}</span>
            <span className={styles.userMeta}>{user.email}</span>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="w-full justify-center bg-transparent border-slate-700 text-slate-200 hover:bg-slate-800 hover:text-white"
            onClick={() => signOut({ callbackUrl: "/login" })}
          >
            <FiLogOut size={14} />
            Sign out
          </Button>
        </div>
      </aside>

      <div className={styles.main}>
        <header className={styles.topbar}>
          <div className={styles.topbarLeft}>
            <button
              type="button"
              className={styles.menuBtn}
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation"
            >
              <FiMenu size={18} />
            </button>
            <div>
              <h1 className="text-base font-semibold text-slate-900 leading-tight">
                {activeNav.label}
              </h1>
            </div>
          </div>

          <div className={styles.topbarRight}>
            <Badge variant={ROLE_BADGE_VARIANT[user.role] || "secondary"}>
              {user.role}
            </Badge>

            <div className={styles.appSwitcherWrap}>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setSwitcherOpen((prev) => !prev)}
                aria-expanded={switcherOpen}
                aria-haspopup="menu"
              >
                <FiGrid size={14} />
                <span className="hidden sm:inline">Apps</span>
              </Button>

              {switcherOpen && (
                <div className={styles.appSwitcherMenu} role="menu">
                  <div className={styles.switcherGrid}>
                    {NAV_ITEMS.map((item) => {
                      const Icon = item.icon;
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          role="menuitem"
                          className={styles.switcherItem}
                          onClick={() => setSwitcherOpen(false)}
                        >
                          <Icon size={16} className="text-[#0f766e]" />
                          <span>{item.label}</span>
                          <span className="text-[11px] font-normal text-slate-500">
                            {item.desc}
                          </span>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className={styles.content}>{children}</main>
      </div>
    </div>
  );
}
