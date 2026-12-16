import { Banknote, FileText, FolderKanban, LayoutDashboard, Receipt, ScrollText, type LucideIcon } from "lucide-react";
import type { Role } from "@/lib/auth";

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  /** Omit = visible to every role. UI convenience only — the API enforces access. */
  roles?: Role[];
}

export const NAV_ITEMS: NavItem[] = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { label: "Projects", href: "/projects", icon: FolderKanban },
  { label: "Quotations", href: "/quotations", icon: FileText },
  { label: "Invoices & Receipts", href: "/invoices", icon: Receipt, roles: ["owner", "accountant"] },
  { label: "Project Expenses", href: "/expenses", icon: Banknote, roles: ["owner", "accountant"] },
  { label: "Audit Logs", href: "/audit-logs", icon: ScrollText, roles: ["owner"] },
];

export const navFor = (role: Role): NavItem[] => NAV_ITEMS.filter((i) => !i.roles || i.roles.includes(role));
