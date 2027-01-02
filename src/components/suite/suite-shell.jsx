"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { signOut } from "next-auth/react";
import {
  FiAlertTriangle,
  FiArrowLeft,
  FiBox,
  FiCheckCircle,
  FiClock,
  FiExternalLink,
  FiGrid,
  FiHome,
  FiLayers,
  FiList,
  FiLogOut,
  FiMenu,
  FiMessageSquare,
  FiPackage,
  FiPlusCircle,
  FiShoppingCart,
  FiTruck,
  FiX,
} from "react-icons/fi";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { OperviaLogo } from "@/components/ui/opervia-logo";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import styles from "./suite-shell.module.scss";

const APPS = [
  { id: "suite", href: "/suite", label: "Suite Home", icon: FiHome, desc: "Live KPIs" },
  { id: "inventory", href: "/inventory", label: "Inventory", icon: FiBox, desc: "Stock & hubs" },
  { id: "orders", href: "/orders", label: "Orders", icon: FiShoppingCart, desc: "Fulfillment" },
  { id: "assistant", href: "/assistant", label: "AI Assistant", icon: FiMessageSquare, desc: "DB insights" },
];

const ROLE_BADGE_VARIANT = {
  Admin: "brand",
  Sales: "warning",
  Warehouse: "secondary",
};

function getActiveAppId(pathname) {
  if (pathname.startsWith("/inventory")) return "inventory";
  if (pathname.startsWith("/orders")) return "orders";
  if (pathname.startsWith("/assistant")) return "assistant";
  return "suite";
}

function getContextualLinks(appId, role) {
  const canCreateOrder = role === "Admin" || role === "Sales";

  if (appId === "inventory") {
    return {
      sectionTitle: "Inventory Views",
      items: [
        { href: "/inventory", label: "Catalog", icon: FiLayers, match: (p, q) => p === "/inventory" && q.get("lowStock") !== "true" },
        { href: "/inventory?lowStock=true", label: "Low Stock Alerts", icon: FiAlertTriangle, match: (p, q) => p === "/inventory" && q.get("lowStock") === "true" },
        { href: "/inventory/movements", label: "Stock History", icon: FiClock, match: (p) => p.startsWith("/inventory/movements") },
      ],
    };
  }

  if (appId === "orders") {
    const items = [
      { href: "/orders", label: "All Orders", icon: FiList, match: (p, q) => p === "/orders" && !q.get("status") },
      { href: "/orders?status=Submitted", label: "Awaiting Approval", icon: FiClock, match: (p, q) => p === "/orders" && q.get("status") === "Submitted" },
      { href: "/orders?status=Approved", label: "Ready to Pack", icon: FiPackage, match: (p, q) => p === "/orders" && q.get("status") === "Approved" },
      { href: "/orders?status=Packed", label: "Ready to Dispatch", icon: FiTruck, match: (p, q) => p === "/orders" && q.get("status") === "Packed" },
    ];
    if (canCreateOrder) {
      items.push({
        href: "/orders/new",
        label: "New Order",
        icon: FiPlusCircle,
        match: (p) => p === "/orders/new",
      });
    }
    return {
      sectionTitle: "Order Queues",
      items,
    };
  }

  if (appId === "assistant") {
    return {
      sectionTitle: "AI Workspace",
      items: [
        { href: "/assistant", label: "Operations Chat", icon: FiMessageSquare, match: (p) => p.startsWith("/assistant") },
        { href: "/suite", label: "Live Metrics", icon: FiCheckCircle, match: () => false },
      ],
    };
  }

  return {
    sectionTitle: "Suite Overview",
    items: [
      { href: "/suite", label: "Dashboard", icon: FiHome, match: (p) => p === "/suite" },
      { href: "/inventory", label: "Inventory App", icon: FiBox, match: () => false },
      { href: "/orders", label: "Orders App", icon: FiShoppingCart, match: () => false },
      { href: "/assistant", label: "AI Assistant", icon: FiMessageSquare, match: () => false },
    ],
  };
}

function SuiteShellInner({ user, children }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const switcherRef = useRef(null);

  const activeAppId = getActiveAppId(pathname);
  const activeApp = APPS.find((app) => app.id === activeAppId) || APPS[0];
  const contextual = getContextualLinks(activeAppId, user.role);
  const activeSubLink = contextual.items.find((item) => item.match(pathname, searchParams));

  useEffect(() => {
    if (!switcherOpen) return;

    const handleClickOutside = (e) => {
      if (switcherRef.current && !switcherRef.current.contains(e.target)) {
        setSwitcherOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === "Escape") setSwitcherOpen(false);
    };

    document.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleEsc);
    };
  }, [switcherOpen]);

  return (
    <div className={`opervia-app ${styles.shell}`}>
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
            <OperviaLogo size={28} />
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

        <div className={styles.appChip}>
          <span>{activeApp.label}</span>
          {activeAppId !== "suite" && (
            <Link
              href="/suite"
              className="text-[11px] font-medium normal-case tracking-normal text-slate-400 hover:text-white inline-flex items-center gap-1"
            >
              <FiArrowLeft size={11} />
              Home
            </Link>
          )}
        </div>

        <nav className={styles.nav} aria-label="App navigation">
          <div className={styles.navSection}>{contextual.sectionTitle}</div>
          {contextual.items.map((item) => {
            const Icon = item.icon;
            const isActive = item.match(pathname, searchParams);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setSidebarOpen(false)}
                className={`${styles.navLink} ${isActive ? styles.navLinkActive : ""}`}
              >
                <Icon size={16} />
                <span>{item.label}</span>
              </Link>
            );
          })}

          <div className={styles.navSection}>Public Showcase</div>
          <Link href="/brand" className={styles.navLink} onClick={() => setSidebarOpen(false)}>
            <FiExternalLink size={15} />
            <span>KOVA Brand Page</span>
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
            <div className="flex items-center gap-2 min-w-0">
              <h1 className="text-base font-semibold text-slate-900 leading-tight truncate">
                {activeApp.label}
              </h1>
              {activeSubLink && activeAppId !== "suite" && (
                <>
                  <span className={styles.breadcrumbSep}>/</span>
                  <span className="text-sm font-medium text-slate-500 truncate hidden sm:inline">
                    {activeSubLink.label}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className={styles.topbarRight}>
            <Badge variant={ROLE_BADGE_VARIANT[user.role] || "secondary"}>
              {user.role}
            </Badge>

            <ThemeToggle />

            <div className={styles.appSwitcherWrap} ref={switcherRef}>
              <Button
                variant={switcherOpen ? "secondary" : "outline"}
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
                  <div className={styles.switcherHeading}>Switch Opervia App</div>
                  <div className={styles.switcherGrid}>
                    {APPS.map((app) => {
                      const Icon = app.icon;
                      const current = app.id === activeAppId;
                      return (
                        <Link
                          key={app.id}
                          href={app.href}
                          role="menuitem"
                          aria-current={current ? "page" : undefined}
                          className={`${styles.switcherItem} ${current ? styles.switcherItemActive : ""}`}
                          onClick={() => setSwitcherOpen(false)}
                        >
                          <Icon size={16} className={current ? "text-[#0f766e]" : "text-slate-600"} />
                          <span>{app.label}</span>
                          <span className="text-[11px] font-normal text-slate-500">
                            {app.desc}
                          </span>
                        </Link>
                      );
                    })}
                  </div>
                  <div className="mt-2 pt-2 border-t border-slate-100">
                    <Link
                      href="/brand"
                      role="menuitem"
                      className="flex items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                      onClick={() => setSwitcherOpen(false)}
                    >
                      <span>KOVA D2C Brand Page</span>
                      <FiExternalLink size={13} />
                    </Link>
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

export default function SuiteShell({ user, children }) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#f6f7f9]" />}>
      <SuiteShellInner user={user}>{children}</SuiteShellInner>
    </Suspense>
  );
}
