"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  LogOut,
  Menu,
  X,
  UsersRound,
  Building2,
  BriefcaseBusiness,
  ListChecks,
  ContactRound,
  ShieldCheck,
  Settings,
} from "lucide-react";
import { useAuth } from "./auth";
import { Brand } from "./brand";
import { NotificationBell } from "./inbox";

const navigation = [
  { text: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { text: "Leads", href: "/leads", icon: UsersRound },
  { text: "Companies", href: "/companies", icon: Building2 },
  { text: "Contacts", href: "/contacts", icon: ContactRound },
  { text: "Deals", href: "/deals", icon: BriefcaseBusiness },
  { text: "Tasks", href: "/tasks", icon: ListChecks },
  { text: "Users", href: "/users", icon: ShieldCheck, admin: true },
];

export function Shell({ children }: { children: ReactNode }) {
  const { session, loading, logout } = useAuth();
  const [menu, setMenu] = useState(false);
  const path = usePathname();
  const router = useRouter();
  useEffect(() => {
    if (!loading && !session) router.replace("/login");
  }, [loading, router, session]);
  if (!session)
    return (
      <div className="center-screen" role="status">
        {loading ? "Checking your session…" : "Redirecting to sign in…"}
      </div>
    );
  const { user } = session;
  const initials = user.name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
  return (
    <div className="workspace">
      <a href="#main-content" className="skip-link">
        Skip to content
      </a>
      <aside className={`sidebar ${menu ? "sidebar-open" : ""}`}>
        <Link
          href="/dashboard"
          className="sidebar-brand"
          onClick={() => setMenu(false)}
          aria-label="Relay dashboard"
        >
          <Brand />
        </Link>
        <nav aria-label="Workspace">
          {navigation
            .filter((entry) => !entry.admin || user.role === "ADMIN")
            .map(({ text, href, icon: Icon }) => {
              const active = path === href || path.startsWith(`${href}/`);
              return (
                <Link
                  key={href}
                  href={href}
                  onClick={() => setMenu(false)}
                  aria-current={active ? "page" : undefined}
                  className={active ? "nav-current" : ""}
                >
                  <Icon size={18} aria-hidden />
                  {text}
                </Link>
              );
            })}
        </nav>
        <div className="sidebar-footer">
          <span className="avatar" aria-hidden>
            {initials}
          </span>
          <div>
            <strong>{user.name}</strong>
            <small>
              {user.role === "ADMIN" ? "Administrator" : "Sales representative"}
            </small>
          </div>
        </div>
      </aside>
      {menu && (
        <button
          className="mobile-overlay"
          type="button"
          aria-label="Close navigation"
          onClick={() => setMenu(false)}
        />
      )}
      <div className="workspace-body">
        <header className="topbar">
          <button
            type="button"
            className="icon-button mobile-menu"
            aria-expanded={menu}
            aria-label={menu ? "Close navigation" : "Open navigation"}
            onClick={() => setMenu(!menu)}
          >
            {menu ? <X size={21} /> : <Menu size={21} />}
          </button>
          <span className="topbar-path">
            {navigation.find(
              ({ href }) => path === href || path.startsWith(`${href}/`),
            )?.text ??
              (path === "/settings"
                ? "Account settings"
                : path === "/notifications"
                  ? "Notifications"
                  : "Workspace")}
          </span>
          <div className="topbar-actions">
            <NotificationBell />
            <Link
              href="/settings"
              className="icon-button"
              aria-label="Account settings"
            >
              <Settings size={18} aria-hidden />
            </Link>
            <button
              type="button"
              className="button button-quiet"
              onClick={logout}
            >
              <LogOut size={16} aria-hidden /> Sign out
            </button>
          </div>
        </header>
        <main id="main-content" className="main-content">
          {children}
        </main>
      </div>
    </div>
  );
}
