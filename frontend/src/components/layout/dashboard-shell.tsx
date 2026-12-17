"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ChevronRight, Loader2, LogOut, Menu, PanelLeft, Plus, Search, X } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { BrandLogo } from "@/components/brand-logo";
import { Button } from "@/components/ui/button";
import { NAV_SECTIONS, navFor, pageTitleFor } from "@/components/layout/nav-config";
import { ROLE_LABEL, type AuthUser } from "@/lib/auth";
import { cn } from "@/lib/utils";

function initials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

function SidebarContent({
  user,
  onNavigate,
  onLogout,
}: {
  user: AuthUser;
  onNavigate?: () => void;
  onLogout: () => void;
}) {
  const pathname = usePathname();
  const items = navFor(user.role);

  return (
    <div className="flex h-full flex-col border-r border-[#ECEFF5] bg-white text-slate-700">
      {/* Brand Header */}
      <div className="flex h-16 items-center justify-between px-5">
        <Link href="/dashboard" onClick={onNavigate} className="flex items-center gap-2.5">
          <BrandLogo size="sm" />
          <div className="leading-tight">
            <p className="text-[15px] font-semibold tracking-tight text-slate-900">Prime Aluminium</p>
            <p className="text-[10px] font-medium tracking-wide text-slate-400">Fabrication &amp; Finance</p>
          </div>
        </Link>
        <PanelLeft className="hidden h-4 w-4 text-slate-400 md:block" aria-hidden />
      </div>

      {/* Grouped Navigation */}
      <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-4" aria-label="Main">
        {NAV_SECTIONS.map((section) => {
          const sectionItems = items.filter((item) => item.section === section);
          if (sectionItems.length === 0) return null;

          return (
            <div key={section}>
              <p className="mb-2 px-3 text-[11px] font-medium tracking-wide text-slate-400">{section}</p>
              <div className="space-y-1">
                {sectionItems.map(({ label, href, icon: Icon, badge }) => {
                  const active = pathname === href || pathname.startsWith(`${href}/`);
                  return (
                    <Link
                      key={href}
                      href={href}
                      onClick={onNavigate}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "group flex items-center justify-between rounded-xl px-3 py-2.5 text-[13.5px] transition-all",
                        active
                          ? "bg-[#F3F4F8] font-semibold text-slate-900"
                          : "font-medium text-slate-600 hover:bg-[#F8F9FB] hover:text-slate-900",
                      )}
                    >
                      <span className="flex items-center gap-3">
                        <Icon
                          className={cn(
                            "h-[18px] w-[18px] shrink-0 transition-colors",
                            active ? "text-[#7C5CFA]" : "text-slate-400 group-hover:text-slate-600",
                          )}
                          strokeWidth={1.85}
                          aria-hidden
                        />
                        {label}
                      </span>
                      {badge ? (
                        <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-emerald-700">
                          {badge}
                        </span>
                      ) : (
                        <ChevronRight
                          className={cn(
                            "h-3.5 w-3.5 transition-opacity",
                            active ? "text-slate-400 opacity-100" : "text-slate-300 opacity-0 group-hover:opacity-100",
                          )}
                          aria-hidden
                        />
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      {/* User Profile Card (click profile to open /profile settings) */}
      <div className="border-t border-[#ECEFF5] p-3.5">
        <div className="flex items-center gap-2 rounded-xl bg-[#F8F9FB] p-2">
          <Link
            href="/profile"
            onClick={onNavigate}
            className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg p-0.5 transition-colors hover:bg-white"
            title="Manage Profile, PIN & Password"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-violet-100 text-xs font-semibold text-[#6D4AE8]">
              {initials(user.name)}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-semibold text-slate-900">{user.name}</p>
              <p className="truncate text-[11px] font-medium text-slate-500">{ROLE_LABEL[user.role]}</p>
            </div>
          </Link>
          <button
            type="button"
            onClick={onLogout}
            title="Log out"
            aria-label="Log out"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white hover:text-rose-600"
          >
            <LogOut className="h-4 w-4" aria-hidden />
          </button>
        </div>
      </div>
    </div>
  );
}

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const { user, loading, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [quickQuery, setQuickQuery] = useState("");

  useEffect(() => {
    if (!loading && !user) router.replace("/login");
  }, [loading, user, router]);

  useEffect(() => setOpen(false), [pathname]);

  async function handleLogout() {
    await logout();
    router.replace("/login");
  }

  function handleQuickSearch(e: React.FormEvent) {
    e.preventDefault();
    const q = quickQuery.trim();
    if (!q) return;
    router.push(`/projects?q=${encodeURIComponent(q)}`);
  }

  if (loading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8F9FB]" role="status" aria-label="Loading">
        <Loader2 className="h-6 w-6 animate-spin text-[#7C5CFA]" />
      </div>
    );
  }

  const canCreateQuote = user.role === "owner" || user.role === "estimator";

  return (
    <div className="min-h-screen bg-[#F8F9FB]">
      {/* Desktop white sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 md:block">
        <SidebarContent user={user} onLogout={handleLogout} />
      </aside>

      {/* Mobile drawer */}
      {open && (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
          <div className="absolute inset-0 bg-slate-900/35 backdrop-blur-[1px]" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-64 shadow-2xl">
            <Button
              variant="ghost"
              size="icon"
              aria-label="Close menu"
              className="absolute right-2.5 top-3.5 z-10 text-slate-500 hover:bg-slate-100"
              onClick={() => setOpen(false)}
            >
              <X className="h-5 w-5" />
            </Button>
            <SidebarContent user={user} onNavigate={() => setOpen(false)} onLogout={handleLogout} />
          </div>
        </div>
      )}

      {/* Main Content Area with Sticky Top Bar */}
      <div className="md:pl-64">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-[#ECEFF5] bg-white/95 px-4 backdrop-blur sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              aria-label="Open menu"
              className="md:hidden"
              onClick={() => setOpen(true)}
            >
              <Menu className="h-5 w-5 text-slate-700" />
            </Button>
            <h2 className="text-[15px] font-semibold tracking-tight text-slate-900">{pageTitleFor(pathname)}</h2>
          </div>

          <div className="flex items-center gap-3">
            <form onSubmit={handleQuickSearch} className="relative hidden sm:block">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden
              />
              <input
                type="search"
                value={quickQuery}
                onChange={(e) => setQuickQuery(e.target.value)}
                placeholder="Search projects…"
                className="h-9 w-56 rounded-xl border border-transparent bg-[#F4F5F8] pl-9 pr-3 text-[13px] text-slate-800 placeholder:text-slate-400 transition-all outline-none focus:border-violet-300 focus:bg-white focus:ring-3 focus:ring-violet-100 lg:w-64"
              />
            </form>

            {canCreateQuote && (
              <Link href="/quotations/new">
                <Button size="sm" className="h-9 rounded-xl bg-[#7C5CFA] px-3.5 text-[13px] font-medium text-white shadow-xs hover:bg-[#6D4AE8]">
                  <Plus className="mr-1.5 h-4 w-4" aria-hidden />
                  <span className="hidden sm:inline">New Quotation</span>
                  <span className="sm:hidden">New</span>
                </Button>
              </Link>
            )}
          </div>
        </header>

        <main className="mx-auto max-w-[1380px] p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
