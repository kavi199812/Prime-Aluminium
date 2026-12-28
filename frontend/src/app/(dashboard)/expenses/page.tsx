"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Ban,
  Banknote,
  Building2,
  FolderKanban,
  Loader2,
  Paperclip,
  Plus,
  Search,
  ShieldAlert,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { BillUploadBox, validateBillFile } from "@/components/bill-upload-box";
import { ExpenseBillsModal } from "@/components/expense-bills-modal";
import { DateRangeBar, type DateRangeValue } from "@/components/filters/date-range-bar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api, getErrorMessage } from "@/lib/api";
import { formatDate, formatLKR } from "@/lib/formatters";
import { toCents } from "@/lib/money";
import type { Expense, ExpenseCategory, ExpenseSummary, PaginatedResponse, Project } from "@/types/models";

const CATEGORY_LABEL: Record<ExpenseCategory, string> = {
  salary: "Employee Salary",
  material: "Material",
  labor: "Site Labor",
  transport: "Transport",
  utilities: "Utilities",
  rent: "Workshop Rent",
  other: "Other",
};

const CATEGORY_PILL: Record<ExpenseCategory, string> = {
  salary: "bg-violet-50 text-[#6D4AE8]",
  material: "bg-sky-50 text-sky-700",
  labor: "bg-indigo-50 text-indigo-700",
  transport: "bg-amber-50 text-amber-700",
  utilities: "bg-teal-50 text-teal-700",
  rent: "bg-orange-50 text-orange-700",
  other: "bg-slate-100 text-slate-600",
};

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function KpiCard({
  title,
  value,
  sub,
  icon: Icon,
  accent,
}: {
  title: string;
  value: string;
  sub: string;
  icon: React.ComponentType<{ className?: string }>;
  accent: "violet" | "emerald" | "amber" | "slate";
}) {
  const styles: Record<typeof accent, string> = {
    violet: "bg-violet-50 text-[#7C5CFA]",
    emerald: "bg-emerald-50 text-emerald-600",
    amber: "bg-amber-50 text-amber-600",
    slate: "bg-slate-100 text-slate-600",
  };
  return (
    <Card className="gap-3 py-5">
      <CardContent className="flex items-start justify-between gap-3 px-5">
        <div className="min-w-0">
          <p className="text-[12.5px] font-medium text-slate-500">{title}</p>
          <p className="mt-1.5 truncate text-xl font-semibold tracking-tight text-slate-900 tabular-nums">{value}</p>
          <p className="mt-1 truncate text-[11.5px] text-slate-400">{sub}</p>
        </div>
        <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${styles[accent]}`}>
          <Icon className="h-[18px] w-[18px]" />
        </div>
      </CardContent>
    </Card>
  );
}

type ScopeTab = "all" | "salary" | "project" | "overhead";

export default function ExpensesPage() {
  const { user } = useAuth();
  const canView = user?.permissions.view_financials ?? false;

  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [summary, setSummary] = useState<ExpenseSummary | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  const [dateRange, setDateRange] = useState<DateRangeValue>({ preset: "all", from: null, to: null });
  const [scopeTab, setScopeTab] = useState<ScopeTab>("all");
  const [categoryFilter, setCategoryFilter] = useState<"all" | ExpenseCategory>("all");
  const [search, setSearch] = useState("");

  // Add Expense / Pay Salary modal
  const [modalOpen, setModalOpen] = useState(false);
  const [expenseScope, setExpenseScope] = useState<"company" | "project">("company");
  const [projectId, setProjectId] = useState<string>("");
  const [category, setCategory] = useState<ExpenseCategory>("salary");
  const [vendorOrWorker, setVendorOrWorker] = useState("");
  const [description, setDescription] = useState("");
  const [billNo, setBillNo] = useState("");
  const [expenseDate, setExpenseDate] = useState(todayIso());
  const [amount, setAmount] = useState("");
  const [billFiles, setBillFiles] = useState<File[]>([]);
  const [saving, setSaving] = useState(false);
  const [uploadingForId, setUploadingForId] = useState<number | null>(null);
  const [viewingBillsExpense, setViewingBillsExpense] = useState<Expense | null>(null);

  // Void modal
  const [voidTarget, setVoidTarget] = useState<Expense | null>(null);
  const [voidReason, setVoidReason] = useState("");
  const [voiding, setVoiding] = useState(false);

  const load = useCallback(async () => {
    if (!canView) return;
    setLoading(true);
    setError(null);
    try {
      const params = dateRange.from && dateRange.to ? { from: dateRange.from, to: dateRange.to } : undefined;
      const [eRes, pRes] = await Promise.all([
        api.get<PaginatedResponse<Expense> & { summary?: ExpenseSummary }>("/expenses", { params }),
        api.get<PaginatedResponse<Project>>("/projects"),
      ]);
      setExpenses(eRes.data.data);
      if (eRes.data.summary) setSummary(eRes.data.summary);
      setProjects(pRes.data.data);
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [canView, dateRange.from, dateRange.to]);

  useEffect(() => {
    void load();
  }, [load]);

  const openModal = (preset: "salary" | "expense") => {
    setError(null);
    if (preset === "salary") {
      setExpenseScope("company");
      setProjectId("");
      setCategory("salary");
      setDescription(`Monthly salary - ${new Date().toLocaleDateString("en-GB", { month: "long", year: "numeric" })}`);
    } else {
      setExpenseScope("project");
      setCategory("material");
      setDescription("");
    }
    setVendorOrWorker("");
    setBillNo("");
    setExpenseDate(todayIso());
    setAmount("");
    setBillFiles([]);
    setModalOpen(true);
  };

  async function handleSaveExpense(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const amtCents = toCents(amount);
    if (amtCents === null || amtCents <= BigInt(0)) {
      setError("Enter a valid amount greater than Rs. 0.00.");
      return;
    }
    if (expenseScope === "project" && !projectId) {
      setError("Select a project or switch to Company Expense / Payroll.");
      return;
    }
    if (category === "salary" && !vendorOrWorker.trim()) {
      setError("Employee name is required when logging a salary.");
      return;
    }

    setSaving(true);
    try {
      const formData = new FormData();
      if (expenseScope === "project") {
        formData.append("project_id", String(Number(projectId)));
      }
      formData.append("category", category);
      if (vendorOrWorker.trim()) formData.append("vendor_or_worker", vendorOrWorker.trim());
      if (description.trim()) formData.append("description", description.trim());
      if (billNo.trim()) formData.append("bill_no", billNo.trim());
      formData.append("expense_date", expenseDate);
      formData.append("amount", amount.trim());
      billFiles.forEach((f) => formData.append("attachments[]", f));

      await api.post("/expenses", formData);
      const count = billFiles.length;
      setModalOpen(false);
      setBillFiles([]);
      setBanner(
        category === "salary"
          ? `Salary payment recorded for ${vendorOrWorker.trim()} (${formatLKR(amount)}).`
          : `Expense recorded (${CATEGORY_LABEL[category]} — ${formatLKR(amount)})${count > 0 ? ` with ${count} bill${count === 1 ? "" : "s"} attached.` : "."}`,
      );
      await load();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleQuickAttach(expId: number, picked: File[]) {
    if (picked.length === 0) return;
    for (const f of picked) {
      const validationErr = validateBillFile(f);
      if (validationErr) {
        setError(validationErr);
        return;
      }
    }
    setUploadingForId(expId);
    setError(null);
    try {
      const formData = new FormData();
      picked.forEach((f) => formData.append("attachments[]", f));
      await api.post(`/expenses/${expId}/attachments`, formData);
      setBanner(`${picked.length} bill${picked.length === 1 ? "" : "s"} attached.`);
      await load();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setUploadingForId(null);
    }
  }

  async function handleConfirmVoid() {
    if (!voidTarget) return;
    if (voidReason.trim().length < 5) {
      setError("Enter a void reason (minimum 5 characters).");
      return;
    }
    setVoiding(true);
    setError(null);
    try {
      await api.post(`/expenses/${voidTarget.id}/void`, { void_reason: voidReason.trim() });
      setVoidTarget(null);
      setVoidReason("");
      setBanner("Expense voided and recorded in the audit log.");
      await load();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setVoiding(false);
    }
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return expenses.filter((exp) => {
      if (scopeTab === "salary" && exp.category !== "salary") return false;
      if (scopeTab === "project" && exp.project_id === null) return false;
      if (scopeTab === "overhead" && (exp.project_id !== null || exp.category === "salary")) return false;
      if (categoryFilter !== "all" && exp.category !== categoryFilter) return false;
      if (!q) return true;
      return [
        exp.vendor_or_worker,
        exp.description,
        exp.bill_no,
        CATEGORY_LABEL[exp.category],
        exp.project?.project_code,
        exp.project?.title,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [expenses, scopeTab, categoryFilter, search]);

  if (!canView) {
    return (
      <div className="flex flex-col items-center gap-2 py-24 text-center text-slate-600">
        <ShieldAlert className="h-8 w-8 text-rose-500" aria-hidden />
        <h1 className="text-lg font-semibold">Access denied</h1>
        <p className="text-sm">Only Owners and Accountants can view and record expenses and salaries.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight text-slate-900">Expenses &amp; payroll</h1>
          <p className="text-[13px] text-slate-500">
            Log employee salaries, workshop rent, utilities, and project material/labor costs in one place.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            className="h-9 rounded-xl border-violet-200 bg-violet-50/70 text-[#6D4AE8] hover:bg-violet-100"
            onClick={() => openModal("salary")}
          >
            <Users className="mr-1.5 h-4 w-4" aria-hidden />
            Pay Salary
          </Button>
          <Button
            size="sm"
            className="h-9 rounded-xl bg-[#7C5CFA] text-white hover:bg-[#6D4AE8]"
            onClick={() => openModal("expense")}
          >
            <Plus className="mr-1.5 h-4 w-4" aria-hidden />
            Add Expense
          </Button>
        </div>
      </div>

      <DateRangeBar value={dateRange} onChange={setDateRange} />

      {banner && (
        <div
          role="status"
          className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[13px] text-emerald-800"
        >
          <span>{banner}</span>
          <button type="button" aria-label="Dismiss" onClick={() => setBanner(null)} className="rounded p-1 hover:bg-emerald-100">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-[13px] text-rose-700">
          {error}
        </div>
      )}

      {/* Summary KPIs */}
      {summary && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard
            title="Total Valid Expenses"
            value={formatLKR(summary.total_valid)}
            sub="All project & company costs"
            icon={Banknote}
            accent="slate"
          />
          <KpiCard
            title="Salaries This Month"
            value={formatLKR(summary.salaries_this_month)}
            sub={`All-time payroll: ${formatLKR(summary.salaries_total)}`}
            icon={Users}
            accent="violet"
          />
          <KpiCard
            title="Project Fabrication Costs"
            value={formatLKR(summary.project_costs)}
            sub="Materials, site labor & transport"
            icon={FolderKanban}
            accent="emerald"
          />
          <KpiCard
            title="Company Overhead"
            value={formatLKR(summary.company_overhead)}
            sub="Workshop rent, electricity & utilities"
            icon={Building2}
            accent="amber"
          />
        </div>
      )}

      {/* Expenses Ledger Card */}
      <Card>
        <CardHeader className="gap-4 pb-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="inline-flex flex-wrap rounded-xl bg-[#F4F5F8] p-1">
              {(
                [
                  ["all", "All expenses"],
                  ["salary", "Employee salaries"],
                  ["project", "Project costs"],
                  ["overhead", "Company overhead"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setScopeTab(key);
                    setCategoryFilter("all");
                  }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                    scopeTab === key ? "bg-white text-slate-900 shadow-xs" : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter by category"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value as "all" | ExpenseCategory)}
                className="h-9 rounded-xl border border-transparent bg-[#F4F5F8] px-3 text-xs font-medium text-slate-700 outline-none focus:border-violet-300 focus:bg-white"
              >
                <option value="all">All categories</option>
                {(Object.keys(CATEGORY_LABEL) as ExpenseCategory[]).map((cat) => (
                  <option key={cat} value={cat}>
                    {CATEGORY_LABEL[cat]}
                  </option>
                ))}
              </select>

              <div className="relative w-full sm:w-56">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" aria-hidden />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search employee, vendor, bill…"
                  className="h-9 w-full rounded-xl border border-transparent bg-[#F4F5F8] pl-8 pr-3 text-xs text-slate-800 placeholder:text-slate-400 outline-none focus:border-violet-300 focus:bg-white"
                />
              </div>
            </div>
          </div>
        </CardHeader>

        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center py-16 text-slate-500">
              <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#7C5CFA]" aria-hidden />
              Loading expenses…
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-16 text-center">
              <Banknote className="mx-auto h-9 w-9 text-slate-300" aria-hidden />
              <p className="mt-2 text-sm font-medium text-slate-700">No expenses found</p>
              <p className="mt-1 text-xs text-slate-400">Use &ldquo;Pay Salary&rdquo; or &ldquo;Add Expense&rdquo; above to log one.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-[13px]">
                <thead>
                  <tr className="border-b border-[#ECEFF5] text-[12px] font-medium text-slate-400">
                    <th className="py-3 pr-4 font-medium">Date</th>
                    <th className="py-3 pr-4 font-medium">Category</th>
                    <th className="py-3 pr-4 font-medium">Employee / Vendor</th>
                    <th className="py-3 pr-4 font-medium">Allocation</th>
                    <th className="py-3 pr-4 font-medium">Voucher / Bill</th>
                    <th className="py-3 pr-4 text-right font-medium">Amount</th>
                    <th className="py-3 pr-4 font-medium">Status</th>
                    <th className="py-3 text-right font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F3F4F8]">
                  {filtered.map((exp) => {
                    const isVoid = exp.status === "void";
                    return (
                      <tr key={exp.id} className={isVoid ? "bg-rose-50/30 text-slate-400" : "hover:bg-[#FAFBFD]"}>
                        <td className="py-3.5 pr-4 whitespace-nowrap text-xs text-slate-600">{formatDate(exp.expense_date)}</td>
                        <td className="py-3.5 pr-4 whitespace-nowrap">
                          <span className={`inline-flex rounded-lg px-2.5 py-0.5 text-xs font-medium ${CATEGORY_PILL[exp.category]}`}>
                            {CATEGORY_LABEL[exp.category]}
                          </span>
                        </td>
                        <td className="py-3.5 pr-4">
                          <div className="font-medium text-slate-900">{exp.vendor_or_worker || "—"}</div>
                          {exp.description && <div className="text-xs text-slate-400">{exp.description}</div>}
                        </td>
                        <td className="py-3.5 pr-4 whitespace-nowrap text-xs">
                          {exp.project ? (
                            <Link
                              href={`/projects/view?id=${exp.project.id}&tab=expenses`}
                              className="font-medium text-slate-700 hover:text-[#7C5CFA]"
                            >
                              <span className="font-mono font-semibold">{exp.project.project_code}</span>
                              <span className="block max-w-[180px] truncate text-[11px] text-slate-400">{exp.project.title}</span>
                            </Link>
                          ) : (
                            <span className="inline-flex rounded-lg bg-[#F3F4F8] px-2 py-0.5 text-[11px] font-medium text-slate-600">
                              Company / Payroll
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 pr-4 whitespace-nowrap font-mono text-xs text-slate-500">
                          <div>{exp.bill_no || "—"}</div>
                          {(exp.attachments_count ?? (exp.has_attachment ? 1 : 0)) > 0 && (
                            <button
                              type="button"
                              onClick={() => setViewingBillsExpense(exp)}
                              className="mt-1 inline-flex items-center gap-1 rounded-md bg-violet-50 px-2 py-0.5 font-sans text-[11px] font-medium text-[#6D4AE8] hover:bg-violet-100"
                            >
                              <Paperclip className="h-3 w-3" aria-hidden />
                              View {(exp.attachments_count ?? 1) > 1 ? `Bills (${exp.attachments_count})` : "Bill"}
                            </button>
                          )}
                        </td>
                        <td
                          className={`py-3.5 pr-4 text-right whitespace-nowrap font-semibold tabular-nums ${
                            isVoid ? "line-through text-slate-400" : "text-slate-900"
                          }`}
                        >
                          {formatLKR(exp.amount)}
                        </td>
                        <td className="py-3.5 pr-4 whitespace-nowrap text-xs">
                          {isVoid ? (
                            <div>
                              <span className="inline-flex rounded-lg bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700">
                                Void
                              </span>
                              {exp.void_reason && <p className="mt-1 max-w-[160px] truncate text-[11px] text-rose-600">{exp.void_reason}</p>}
                            </div>
                          ) : (
                            <span className="inline-flex rounded-lg bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                              Valid
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 text-right whitespace-nowrap">
                          {!isVoid && (
                            <div className="flex justify-end gap-1.5">
                              <label className="inline-flex h-8 cursor-pointer items-center rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:border-violet-300 hover:bg-violet-50 hover:text-[#6D4AE8]">
                                {uploadingForId === exp.id ? (
                                  <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" aria-hidden />
                                ) : (
                                  <Paperclip className="mr-1 h-3.5 w-3.5" aria-hidden />
                                )}
                                {(exp.attachments_count ?? 0) > 0 ? "+ Bill" : "Attach Bills"}
                                <input
                                  type="file"
                                  multiple
                                  accept="image/jpeg,image/png,image/webp,application/pdf"
                                  disabled={uploadingForId === exp.id}
                                  onChange={(e) => {
                                    const picked = Array.from(e.target.files ?? []);
                                    e.target.value = "";
                                    void handleQuickAttach(exp.id, picked);
                                  }}
                                  className="sr-only"
                                />
                              </label>
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-8 rounded-xl border-rose-200 text-xs text-rose-700 hover:bg-rose-50"
                                onClick={() => {
                                  setVoidReason("");
                                  setVoidTarget(exp);
                                }}
                              >
                                <Ban className="mr-1 h-3.5 w-3.5" aria-hidden />
                                Void
                              </Button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Add Expense / Pay Salary Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-expense-title"
        >
          <div className="w-full max-w-lg rounded-2xl border border-[#ECEFF5] bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between">
              <div>
                <CardTitle id="add-expense-title" className="text-lg">
                  {category === "salary" ? "Record Employee Salary" : "Record Expense"}
                </CardTitle>
                <p className="mt-0.5 text-xs text-slate-500">
                  Logged in the financial audit trail and reflected in Net Profit immediately.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveExpense} className="mt-5 space-y-4">
              {/* Allocation toggle */}
              <div className="grid grid-cols-2 rounded-xl bg-[#F4F5F8] p-1">
                <button
                  type="button"
                  onClick={() => {
                    setExpenseScope("company");
                    setProjectId("");
                  }}
                  className={`rounded-lg py-2 text-xs font-semibold transition-all ${
                    expenseScope === "company" ? "bg-white text-slate-900 shadow-xs" : "text-slate-500"
                  }`}
                >
                  Company / Payroll (No Project)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setExpenseScope("project");
                    if (category === "salary" || category === "rent" || category === "utilities") {
                      setCategory("material");
                    }
                  }}
                  className={`rounded-lg py-2 text-xs font-semibold transition-all ${
                    expenseScope === "project" ? "bg-white text-slate-900 shadow-xs" : "text-slate-500"
                  }`}
                >
                  Project-Specific Cost
                </button>
              </div>

              {expenseScope === "project" && (
                <div className="space-y-1.5">
                  <Label htmlFor="modal-project">Project *</Label>
                  <select
                    id="modal-project"
                    value={projectId}
                    onChange={(e) => setProjectId(e.target.value)}
                    required
                    className="h-9 w-full rounded-xl border border-input bg-white px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    <option value="">Select project…</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.project_code} — {p.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="modal-category">Category *</Label>
                  <select
                    id="modal-category"
                    value={category}
                    onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                    className="h-9 w-full rounded-xl border border-input bg-white px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    <option value="salary">Employee Salary</option>
                    <option value="material">Material</option>
                    <option value="labor">Site Labor</option>
                    <option value="transport">Transport</option>
                    <option value="rent">Workshop Rent</option>
                    <option value="utilities">Utilities (Electricity / Water / Net)</option>
                    <option value="other">Other</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="modal-date">Date *</Label>
                  <Input
                    id="modal-date"
                    type="date"
                    max={todayIso()}
                    value={expenseDate}
                    onChange={(e) => setExpenseDate(e.target.value)}
                    className="h-9 rounded-xl"
                    required
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="modal-vendor">
                    {category === "salary" ? "Employee Name *" : "Vendor / Worker / Payee"}
                  </Label>
                  <Input
                    id="modal-vendor"
                    value={vendorOrWorker}
                    onChange={(e) => setVendorOrWorker(e.target.value)}
                    placeholder={category === "salary" ? "e.g. Kasun Perera (Fabricator)" : "e.g. Alumex PLC / CEB"}
                    className="h-9 rounded-xl"
                    required={category === "salary"}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="modal-bill">
                    {category === "salary" ? "Salary Slip / Ref No." : "Bill / Voucher No."}
                  </Label>
                  <Input
                    id="modal-bill"
                    value={billNo}
                    onChange={(e) => setBillNo(e.target.value)}
                    placeholder={category === "salary" ? "SAL-202612-01" : "ALX-20931"}
                    className="h-9 rounded-xl"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="modal-amount">Amount (Rs.) *</Label>
                <Input
                  id="modal-amount"
                  type="text"
                  inputMode="decimal"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.00"
                  className="h-10 rounded-xl font-mono text-base"
                  required
                />
                {toCents(amount) !== null && (
                  <p className="text-xs font-medium text-slate-500">Preview: {formatLKR(amount)}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="modal-desc">Description / Notes</Label>
                <Textarea
                  id="modal-desc"
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={category === "salary" ? "Monthly salary, OT allowance, EPF…" : "Optional short note (or just attach the bill below)…"}
                  className="rounded-xl"
                />
              </div>

              <div className="space-y-1.5">
                <Label>Supplier Invoices / Bills (Photos or PDFs — Optional)</Label>
                <BillUploadBox files={billFiles} onChange={setBillFiles} onError={(m) => setError(m)} />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" className="rounded-xl" disabled={saving} onClick={() => setModalOpen(false)}>
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-[#7C5CFA] text-white hover:bg-[#6D4AE8]"
                >
                  {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />}
                  {category === "salary" ? "Save Salary" : "Save Expense"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ExpenseBillsModal
        expense={viewingBillsExpense}
        onClose={() => setViewingBillsExpense(null)}
        onExpenseUpdated={(updated) => {
          setViewingBillsExpense(updated);
          setExpenses((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
        }}
      />

      {/* Void Expense Modal */}
      {voidTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="void-exp-title"
        >
          <div className="w-full max-w-md rounded-2xl border bg-white p-6 shadow-2xl">
            <h2 id="void-exp-title" className="text-lg font-semibold text-rose-700">
              Void Expense Record
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Voiding <strong>{CATEGORY_LABEL[voidTarget.category]}</strong> ({formatLKR(voidTarget.amount)}) removes it from
              totals while preserving an immutable audit record.
            </p>
            <div className="mt-4 space-y-1.5">
              <Label htmlFor="void-exp-reason">Mandatory Void Reason *</Label>
              <Textarea
                id="void-exp-reason"
                rows={3}
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                placeholder="e.g. Duplicate salary voucher / cancelled supplier order…"
                className="rounded-xl"
              />
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <Button type="button" variant="outline" className="rounded-xl" disabled={voiding} onClick={() => setVoidTarget(null)}>
                Cancel
              </Button>
              <Button
                type="button"
                variant="destructive"
                className="rounded-xl"
                disabled={voiding || voidReason.trim().length < 5}
                onClick={() => void handleConfirmVoid()}
              >
                {voiding && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />}
                Confirm Void
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
