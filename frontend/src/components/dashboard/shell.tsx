"use client";

import { Building2, ChevronsLeft, ChevronsRight, LayoutDashboard, LogOut, Menu, Settings, Users, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { ThemeToggle } from "@/components/theme-toggle";
import { Alert, Button } from "@/components/ui";
import { canManageSponsors } from "@/lib/permissions";
import { SessionProvider, useSession } from "./session-provider";

const NAV = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/dashboard/sponsors", label: "Sponsors", icon: Building2, needs: "sponsors" },
  { href: "/dashboard/members", label: "Members", icon: Users },
  { href: "/dashboard/settings", label: "Settings", icon: Settings },
] as const;

function NavLinks({ collapsed, onNavigate }: { collapsed: boolean; onNavigate?: () => void }) {
  const pathname = usePathname();
  const { currentOrg } = useSession();
  // Hide links the user's role cannot use (the backend refuses them regardless).
  const items = NAV.filter((n) => !("needs" in n) || (currentOrg ? canManageSponsors(currentOrg.role) : false));
  return (
    <nav aria-label="Main" className="space-y-1">
      {items.map(({ href, label, icon: Icon }) => {
        const active = href === "/dashboard" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            title={collapsed ? label : undefined}
            className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition ${active ? "bg-bg2 font-medium" : "text-muted hover:bg-bg2 hover:text-fg"}`}
          >
            <Icon className="size-4 shrink-0" aria-hidden />
            {!collapsed && <span>{label}</span>}
          </Link>
        );
      })}
    </nav>
  );
}

function OrgSwitcher() {
  const router = useRouter();
  const { state, currentOrg, selectOrg } = useSession();
  if (state.status !== "ready") return null;
  const orgs = state.me.organizations;
  if (orgs.length === 0) return null;
  return (
    <div className="min-w-0">
      <label htmlFor="org-switcher" className="sr-only">
        Organization
      </label>
      <select
        id="org-switcher"
        value={currentOrg?.id ?? ""}
        onChange={(e) => (e.target.value === "__new__" ? router.push("/dashboard/new") : selectOrg(e.target.value))}
        className="max-w-48 truncate rounded-lg border border-line bg-surface px-3 py-2 text-sm outline-none focus:border-accent sm:max-w-64"
      >
        {orgs.map((o) => (
          <option key={o.id} value={o.id}>
            {o.name}
          </option>
        ))}
        <option value="__new__">+ New organization</option>
      </select>
    </div>
  );
}

function Frame({ children }: { children: ReactNode }) {
  const { state, signOut, reload } = useSession();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const email = state.status === "ready" ? state.me.email : null;

  return (
    <div className="flex min-h-screen">
      <aside className={`hidden shrink-0 border-r border-line bg-bg2 p-3 transition-[width] md:block ${collapsed ? "w-16" : "w-60"}`}>
        <div className={`mb-6 flex items-center ${collapsed ? "justify-center" : "justify-between px-2"}`}>
          {!collapsed && <span className="font-semibold tracking-tight">Pledora</span>}
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="rounded-md p-1.5 text-muted hover:bg-surface hover:text-fg"
          >
            {collapsed ? <ChevronsRight className="size-4" aria-hidden /> : <ChevronsLeft className="size-4" aria-hidden />}
          </button>
        </div>
        <NavLinks collapsed={collapsed} />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 items-center justify-between gap-3 border-b border-line px-4">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen((o) => !o)}
              aria-label={mobileOpen ? "Close menu" : "Open menu"}
              aria-expanded={mobileOpen}
              className="rounded-md p-2 hover:bg-bg2 md:hidden"
            >
              {mobileOpen ? <X className="size-5" aria-hidden /> : <Menu className="size-5" aria-hidden />}
            </button>
            <OrgSwitcher />
          </div>
          <div className="flex items-center gap-3">
            <ThemeToggle />
            {email && <span className="hidden max-w-56 truncate text-sm text-muted sm:block">{email}</span>}
            <Button variant="secondary" onClick={signOut} className="gap-2 !px-3 !py-2">
              <LogOut className="size-4" aria-hidden />
              Sign out
            </Button>
          </div>
        </header>

        {mobileOpen && (
          <div className="border-b border-line bg-bg2 p-3 md:hidden">
            <NavLinks collapsed={false} onNavigate={() => setMobileOpen(false)} />
          </div>
        )}

        <main className="flex-1 p-5 md:p-8">
          {state.status === "loading" && <p className="text-sm text-muted">Loading…</p>}
          {state.status === "error" && (
            <div className="max-w-md space-y-3">
              <Alert>We couldn&apos;t load your account. Check your connection and try again.</Alert>
              <Button variant="secondary" onClick={() => void reload()}>
                Try again
              </Button>
            </div>
          )}
          {state.status === "ready" && children}
        </main>
      </div>
    </div>
  );
}

export function DashboardShell({ children }: { children: ReactNode }) {
  return (
    <SessionProvider>
      <Frame>{children}</Frame>
    </SessionProvider>
  );
}
