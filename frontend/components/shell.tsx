"use client";

import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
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
import type { Account } from "@/lib/api";
import { useAuth } from "./auth";
import { Brand } from "./brand";
import { NotificationBell } from "@/features/notifications/inbox";

const navigation = [
  { text: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { text: "Leads", href: "/leads", icon: UsersRound },
  { text: "Companies", href: "/companies", icon: Building2 },
  { text: "Contacts", href: "/contacts", icon: ContactRound },
  { text: "Deals", href: "/deals", icon: BriefcaseBusiness },
  { text: "Tasks", href: "/tasks", icon: ListChecks },
  { text: "Users", href: "/users", icon: ShieldCheck, admin: true },
];

function WorkspaceNavigation({
  user,
  path,
  onNavigate,
}: {
  user: Account;
  path: string;
  onNavigate?: () => void;
}) {
  const initials = user.name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
  return (
    <>
      <Link
        href="/dashboard"
        className="sidebar-brand"
        onClick={onNavigate}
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
                onClick={onNavigate}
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
    </>
  );
}

function wrapDrawerFocus(event: KeyboardEvent<HTMLDialogElement>) {
  if (event.key !== "Tab") return;
  const controls = event.currentTarget.querySelectorAll<HTMLElement>(
    "button:not(:disabled), a[href]",
  );
  const first = controls[0];
  const last = controls[controls.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

export function Shell({ children }: { children: ReactNode }) {
  const { session, loading, restoreError, retryRestore, logout } = useAuth();
  const drawer = useRef<HTMLDialogElement>(null);
  const [menu, setMenu] = useState(false);
  const path = usePathname();
  const router = useRouter();
  useEffect(() => {
    if (loading || session || restoreError) return;
    const { pathname, search, hash } = window.location;
    const next = new URLSearchParams({ next: pathname + search + hash });
    router.replace(`/login?${next}`);
  }, [loading, restoreError, router, session]);

  useEffect(() => {
    const mobile = window.matchMedia("(max-width: 760px)");
    function closeOnDesktop(event: MediaQueryListEvent) {
      if (!event.matches) drawer.current?.close();
    }
    mobile.addEventListener("change", closeOnDesktop);
    return () => mobile.removeEventListener("change", closeOnDesktop);
  }, []);

  if (!session)
    return (
      <div className="center-screen">
        {restoreError ? (
          <div className="session-retry">
            <p role="alert">
              We couldn’t check your session. Try again to reconnect.
            </p>
            <button type="button" className="button" onClick={retryRestore}>
              Retry session check
            </button>
          </div>
        ) : (
          <p role="status">
            {loading ? "Checking your session…" : "Redirecting to sign in…"}
          </p>
        )}
      </div>
    );

  return (
    <div className="workspace">
      <a href="#main-content" className="skip-link">
        Skip to content
      </a>
      <aside className="sidebar">
        <WorkspaceNavigation user={session.user} path={path} />
      </aside>
      <dialog
        ref={drawer}
        id="workspace-navigation"
        className="navigation-drawer"
        aria-label="Workspace navigation"
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
        onClose={() => setMenu(false)}
        onKeyDown={wrapDrawerFocus}
      >
        <div className="sidebar drawer-panel">
          <button
            type="button"
            className="icon-button drawer-close"
            aria-label="Close navigation"
            onClick={() => drawer.current?.close()}
          >
            <X size={21} aria-hidden />
          </button>
          <WorkspaceNavigation
            user={session.user}
            path={path}
            onNavigate={() => drawer.current?.close()}
          />
        </div>
      </dialog>
      <div className="workspace-body">
        <header className="topbar">
          <button
            type="button"
            className="icon-button mobile-menu"
            aria-expanded={menu}
            aria-controls="workspace-navigation"
            aria-haspopup="dialog"
            aria-label="Open navigation"
            onClick={() => {
              drawer.current?.showModal();
              setMenu(true);
            }}
          >
            <Menu size={21} aria-hidden />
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
        <main id="main-content" className="main-content" tabIndex={-1}>
          {children}
        </main>
      </div>
    </div>
  );
}
