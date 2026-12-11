import { Suspense, type ReactNode } from "react";
import { DashboardShell } from "@/components/dashboard/shell";

export default function DashboardLayout({ children }: { children: ReactNode }) {
  // The shell reads the current path (usePathname), which is only known per request on dynamic routes
  // such as /dashboard/sponsors/[sponsorId]; Next requires such reads to sit inside a Suspense boundary.
  return (
    <Suspense fallback={<p className="p-8 text-sm text-muted">Loading…</p>}>
      <DashboardShell>{children}</DashboardShell>
    </Suspense>
  );
}
