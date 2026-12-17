import {
  Banknote,
  FileText,
  FolderKanban,
  LayoutDashboard,
  Receipt,
  ScrollText,
  TrendingUp,
  UserCog,
  type LucideIcon,
} from "lucide-react";
import type { Role } from "@/lib/auth";

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  section: "General" | "Finance" | "System";
  badge?: string;
  /** Omit = visible to every role. UI convenience only — the API enforces access. */
  roles?: Role[];
}

export const NAV_ITEMS: NavItem[] = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard, section: "General" },
  { label: "Projects", href: "/projects", icon: FolderKanban, section: "General" },
  { label: "Quotations", href: "/quotations", icon: FileText, section: "General", badge: "BOQ" },
  {
    label: "Sales",
    href: "/sales",
    icon: TrendingUp,
    section: "Finance",
    roles: ["owner", "accountant"],
  },
  {
    label: "Invoices & Receipts",
    href: "/invoices",
    icon: Receipt,
    section: "Finance",
    roles: ["owner", "accountant"],
  },
  {
    label: "Expenses & Payroll",
    href: "/expenses",
    icon: Banknote,
    section: "Finance",
    roles: ["owner", "accountant"],
  },
  {
    label: "Audit Logs",
    href: "/audit-logs",
    icon: ScrollText,
    section: "System",
    roles: ["owner"],
  },
  {
    label: "Profile & Security",
    href: "/profile",
    icon: UserCog,
    section: "System",
  },
];

export const NAV_SECTIONS: NavItem["section"][] = ["General", "Finance", "System"];

export const navFor = (role: Role): NavItem[] => NAV_ITEMS.filter((i) => !i.roles || i.roles.includes(role));

export function pageTitleFor(pathname: string): string {
  if (pathname.startsWith("/dashboard")) return "Analytics Overview";
  if (pathname.startsWith("/projects/")) return "Project Financial Hub";
  if (pathname.startsWith("/projects")) return "Projects";
  if (pathname.startsWith("/quotations/new")) return "New Quotation";
  if (pathname.startsWith("/quotations")) return "Quotations";
  if (pathname.startsWith("/sales")) return "Sales & Revenue";
  if (pathname.startsWith("/invoices")) return "Invoices & Receipts";
  if (pathname.startsWith("/expenses")) return "Expenses & Payroll";
  if (pathname.startsWith("/audit-logs")) return "Audit Logs";
  if (pathname.startsWith("/profile")) return "Profile & Security";
  return "Prime Aluminium";
}
