"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Ban,
  Banknote,
  FileText,
  Loader2,
  Plus,
  Printer,
  Receipt,
  X,
} from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api, getErrorMessage } from "@/lib/api";
import { formatDate, formatLKR } from "@/lib/formatters";
import { suggestedMilestoneAmount, sumAmounts, toCents } from "@/lib/money";
import type {
  Expense,
  ExpenseCategory,
  Invoice,
  MilestoneType,
  PaginatedResponse,
  Payment,
  PaymentMethod,
  Project,
  Quotation,
} from "@/types/models";

const MILESTONE_LABELS: Record<MilestoneType, string> = {
  advance_50: "Advance (50%)",
  progress_30: "Progress (30%)",
  final_20: "Final (20%)",
  custom: "Custom Amount",
};

const METHOD_LABELS: Record<PaymentMethod, string> = {
  bank_transfer: "Bank Transfer",
  cheque: "Cheque",
  cash: "Cash",
};

const CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  material: "Material",
  labor: "Labor",
  transport: "Transport",
  other: "Other",
};

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function SummaryCard({
  label,
  value,
  sub,
  tone,
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: "good" | "bad" | "warn";
}) {
  const color =
    tone === "good"
      ? "text-emerald-700"
      : tone === "bad"
        ? "text-red-600"
        : tone === "warn"
          ? "text-amber-700"
          : "text-slate-900";
  return (
    <Card>
      <CardHeader className="pb-1.5">
        <CardTitle className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</CardTitle>
      </CardHeader>
      <CardContent>
        <p className={`font-mono text-xl font-bold tabular-nums ${color}`}>{value}</p>
        {sub && <p className="mt-1 text-xs text-slate-500">{sub}</p>}
      </CardContent>
    </Card>
  );
}

export default function ProjectDetailsHubPage() {
  const { id } = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const canViewFinancials = user?.permissions.view_financials ?? false;

  const initialTab = searchParams.get("tab") === "expenses" ? "expenses" : "payments";
  const [activeTab, setActiveTab] = useState<"payments" | "expenses">(initialTab);

  const [project, setProject] = useState<Project | null>(null);
  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ text: string; receiptId?: number; receiptNumber?: string } | null>(null);

  // Record Payment modal
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [payInvoiceId, setPayInvoiceId] = useState<string>("");
  const [payMilestone, setPayMilestone] = useState<MilestoneType>("advance_50");
  const [payAmount, setPayAmount] = useState<string>("");
  const [payDate, setPayDate] = useState<string>(todayIso());
  const [payMethod, setPayMethod] = useState<PaymentMethod>("bank_transfer");
  const [payRef, setPayRef] = useState<string>("");
  const [savingPayment, setSavingPayment] = useState(false);

  // Add Expense form
  const [expCategory, setExpCategory] = useState<ExpenseCategory>("material");
  const [expVendor, setExpVendor] = useState("");
  const [expDesc, setExpDesc] = useState("");
  const [expBillNo, setExpBillNo] = useState("");
  const [expDate, setExpDate] = useState(todayIso());
  const [expAmount, setExpAmount] = useState("");
  const [savingExpense, setSavingExpense] = useState(false);

  // Void modal (shared for payment or expense)
  const [voidTarget, setVoidTarget] = useState<{ kind: "payment" | "expense"; id: number; label: string } | null>(null);
  const [voidReason, setVoidReason] = useState("");
  const [voiding, setVoiding] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const [projRes, quoteRes] = await Promise.all([
        api.get<{ data: Project }>(`/projects/${id}`),
        api.get<PaginatedResponse<Quotation>>("/quotations", { params: { project_id: id } }),
      ]);
      setProject(projRes.data.data);
      setQuotations(quoteRes.data.data);

      if (canViewFinancials) {
        const [invRes, payRes, expRes] = await Promise.all([
          api.get<PaginatedResponse<Invoice>>("/invoices", { params: { project_id: id } }),
          api.get<PaginatedResponse<Payment>>("/payments", { params: { project_id: id } }),
          api.get<PaginatedResponse<Expense>>("/expenses", { params: { project_id: id } }),
        ]);
        setInvoices(invRes.data.data);
        setPayments(payRes.data.data);
        setExpenses(expRes.data.data);
      }
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [id, canViewFinancials]);

  useEffect(() => {
    void load();
  }, [load]);

  const payableInvoices = useMemo(
    () => invoices.filter((inv) => inv.status === "unpaid" || inv.status === "partial"),
    [invoices],
  );

  const selectedInvoice = useMemo(
    () => invoices.find((inv) => String(inv.id) === payInvoiceId) ?? null,
    [invoices, payInvoiceId],
  );

  const computeSuggested = useCallback(
    (invoiceIdStr: string, milestone: MilestoneType, currentInvoices: Invoice[], proj: Project | null) => {
      const inv = currentInvoices.find((i) => String(i.id) === invoiceIdStr) ?? null;
      const baseTotal = inv?.total_amount ?? proj?.total_value ?? "0.00";
      return suggestedMilestoneAmount(baseTotal, milestone, inv?.outstanding ?? null);
    },
    [],
  );

  const openPaymentModal = useCallback(() => {
    const defaultInv = payableInvoices[0] ? String(payableInvoices[0].id) : "";
    // Suggest the next logical milestone based on valid payments already recorded
    const validMilestones = new Set(payments.filter((p) => p.status === "valid").map((p) => p.milestone_type));
    const nextMilestone: MilestoneType = !validMilestones.has("advance_50")
      ? "advance_50"
      : !validMilestones.has("progress_30")
        ? "progress_30"
        : !validMilestones.has("final_20")
          ? "final_20"
          : "custom";

    setPayInvoiceId(defaultInv);
    setPayMilestone(nextMilestone);
    setPayAmount(computeSuggested(defaultInv, nextMilestone, invoices, project));
    setPayDate(todayIso());
    setPayMethod("bank_transfer");
    setPayRef("");
    setPayModalOpen(true);
  }, [payableInvoices, payments, computeSuggested, invoices, project]);

  // Honor deep link from Dashboard (?tab=payments&action=record)
  useEffect(() => {
    if (!loading && project && canViewFinancials && searchParams.get("action") === "record") {
      setActiveTab("payments");
      openPaymentModal();
    }
    // Run only once after initial project load
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, project?.id]);

  function handleMilestoneChange(next: MilestoneType) {
    setPayMilestone(next);
    if (next !== "custom") {
      setPayAmount(computeSuggested(payInvoiceId, next, invoices, project));
    }
  }

  function handleInvoiceSelect(nextInvoiceId: string) {
    setPayInvoiceId(nextInvoiceId);
    if (payMilestone !== "custom") {
      setPayAmount(computeSuggested(nextInvoiceId, payMilestone, invoices, project));
    }
  }

  async function handleRecordPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!project) return;
    setError(null);

    const amtCents = toCents(payAmount);
    if (amtCents === null || amtCents <= BigInt(0)) {
      setError("Enter a valid payment amount greater than Rs. 0.00.");
      return;
    }
    if (selectedInvoice) {
      const cap = toCents(selectedInvoice.outstanding) ?? BigInt(0);
      if (amtCents > cap) {
        setError(`Amount exceeds invoice outstanding balance (${formatLKR(selectedInvoice.outstanding)}).`);
        return;
      }
    }
    if (payMethod !== "cash" && !payRef.trim()) {
      setError("Reference number is required for Bank Transfer and Cheque payments.");
      return;
    }

    setSavingPayment(true);
    try {
      const res = await api.post<{ data: Payment }>("/payments", {
        project_id: project.id,
        invoice_id: payInvoiceId ? Number(payInvoiceId) : null,
        milestone_type: payMilestone,
        amount: payAmount.trim(),
        payment_date: payDate,
        payment_method: payMethod,
        reference_no: payRef.trim() || null,
      });
      const created = res.data.data;
      setPayModalOpen(false);
      setBanner({
        text: `Receipt ${created.receipt_number} issued for ${formatLKR(created.amount)}.`,
        receiptId: created.id,
        receiptNumber: created.receipt_number,
      });
      await load();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSavingPayment(false);
    }
  }

  async function handleAddExpense(e: React.FormEvent) {
    e.preventDefault();
    if (!project) return;
    setError(null);

    const amtCents = toCents(expAmount);
    if (amtCents === null || amtCents <= BigInt(0)) {
      setError("Enter a valid expense amount greater than Rs. 0.00.");
      return;
    }

    setSavingExpense(true);
    try {
      await api.post("/expenses", {
        project_id: project.id,
        category: expCategory,
        vendor_or_worker: expVendor.trim() || null,
        description: expDesc.trim() || null,
        bill_no: expBillNo.trim() || null,
        expense_date: expDate,
        amount: expAmount.trim(),
      });
      setExpVendor("");
      setExpDesc("");
      setExpBillNo("");
      setExpAmount("");
      setBanner({ text: "Project expense logged and project profitability updated." });
      await load();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSavingExpense(false);
    }
  }

  async function handleConfirmVoid() {
    if (!voidTarget) return;
    if (voidReason.trim().length < 5) {
      setError("Please enter a void reason (at least 5 characters).");
      return;
    }
    setVoiding(true);
    setError(null);
    try {
      const endpoint =
        voidTarget.kind === "payment"
          ? `/payments/${voidTarget.id}/void`
          : `/expenses/${voidTarget.id}/void`;
      await api.post(endpoint, { void_reason: voidReason.trim() });
      setBanner({ text: `${voidTarget.label} has been voided and balances recalculated.` });
      setVoidTarget(null);
      setVoidReason("");
      await load();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setVoiding(false);
    }
  }

  const expenseTotalsByCategory = useMemo(() => {
    const valid = expenses.filter((e) => e.status === "valid");
    return (["material", "labor", "transport", "other"] as const).map((cat) => ({
      cat,
      total: sumAmounts(valid.filter((e) => e.category === cat).map((e) => e.amount)),
    }));
  }, [expenses]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20 text-slate-500">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" aria-hidden />
        Loading project hub…
      </div>
    );
  }

  if (!project) {
    return (
      <div className="space-y-4 py-12 text-center">
        <p className="text-sm text-red-700">{error ?? "Project not found."}</p>
        <Link href="/projects">
          <Button variant="outline">Back to Projects</Button>
        </Link>
      </div>
    );
  }

  const isNegativeProfit = project.net_profit?.startsWith("-") ?? false;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <Link href="/projects" className="mb-1 inline-flex items-center text-xs font-medium text-slate-500 hover:text-slate-800">
            <ArrowLeft className="mr-1 h-3.5 w-3.5" aria-hidden />
            Back to Projects
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{project.title}</h1>
            <Badge variant="outline" className="font-mono text-xs">
              {project.project_code}
            </Badge>
            <Badge variant="secondary" className="capitalize">
              {project.status.replace("_", " ")}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Client: <strong className="text-slate-900">{project.customer?.name ?? "—"}</strong>
            {project.customer?.phone ? ` · ${project.customer.phone}` : ""}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {quotations[0] && (
            <Link href={`/quotations/${quotations[0].id}/print`}>
              <Button variant="outline" size="sm">
                <FileText className="mr-1.5 h-4 w-4" aria-hidden />
                {quotations[0].quote_number}
              </Button>
            </Link>
          )}
          {canViewFinancials && invoices[0] && (
            <Link href={`/invoices/${invoices[0].id}/print`}>
              <Button variant="outline" size="sm">
                <Printer className="mr-1.5 h-4 w-4" aria-hidden />
                {invoices[0].invoice_number}
              </Button>
            </Link>
          )}
          {canViewFinancials && (
            <Button size="sm" onClick={openPaymentModal}>
              <Plus className="mr-1.5 h-4 w-4" aria-hidden />
              Record Payment
            </Button>
          )}
        </div>
      </div>

      {banner && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          <span>{banner.text}</span>
          <div className="flex items-center gap-2">
            {banner.receiptId && (
              <Link href={`/payments/${banner.receiptId}/print`}>
                <Button size="sm" variant="outline" className="border-emerald-300 bg-white text-emerald-800 hover:bg-emerald-100">
                  <Printer className="mr-1.5 h-3.5 w-3.5" aria-hidden />
                  Print {banner.receiptNumber}
                </Button>
              </Link>
            )}
            <button type="button" aria-label="Dismiss" onClick={() => setBanner(null)} className="rounded p-1 hover:bg-emerald-100">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Top Financial Summary Cards (Net Profit & financial metrics hidden for estimator) */}
      <div className={`grid gap-4 sm:grid-cols-2 ${canViewFinancials ? "xl:grid-cols-5" : "max-w-sm"}`}>
        <SummaryCard label="Project Value" value={formatLKR(project.total_value)} />
        {canViewFinancials && (
          <>
            <SummaryCard label="Total Paid" value={formatLKR(project.paid_amount)} tone="good" />
            <SummaryCard
              label="Pending Receivable"
              value={formatLKR(project.pending_receivable)}
              tone={project.pending_receivable !== "0.00" ? "warn" : undefined}
            />
            <SummaryCard label="Total Expenses" value={formatLKR(project.total_expenses)} />
            <SummaryCard
              label="Net Profit"
              value={formatLKR(project.net_profit)}
              tone={isNegativeProfit ? "bad" : "good"}
              sub="Project Value − Expenses"
            />
          </>
        )}
      </div>

      {/* Scope summary for estimators & all roles */}
      {project.scope_summary && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-slate-600">Scope Summary</CardTitle>
          </CardHeader>
          <CardContent className="text-sm whitespace-pre-line text-slate-800">{project.scope_summary}</CardContent>
        </Card>
      )}

      {/* Financial Tabs (owner & accountant only; backend also enforces 403 for estimators) */}
      {canViewFinancials ? (
        <div className="space-y-4">
          <div role="tablist" aria-label="Project financial tabs" className="flex border-b border-slate-200">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "payments"}
              onClick={() => setActiveTab("payments")}
              className={`flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition-colors ${
                activeTab === "payments"
                  ? "border-slate-900 text-slate-900"
                  : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
            >
              <Receipt className="h-4 w-4" aria-hidden />
              Milestone Payments ({payments.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "expenses"}
              onClick={() => setActiveTab("expenses")}
              className={`flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition-colors ${
                activeTab === "expenses"
                  ? "border-slate-900 text-slate-900"
                  : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
            >
              <Banknote className="h-4 w-4" aria-hidden />
              Project Expenses ({expenses.length})
            </button>
          </div>

          {/* TAB 1: Milestone Payments */}
          {activeTab === "payments" && (
            <Card>
              <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle className="text-base">Milestone Payments &amp; Receipts</CardTitle>
                  <CardDescription>
                    Receipts are immutable once issued. Corrections require voiding with a mandatory reason.
                  </CardDescription>
                </div>
                <Button size="sm" onClick={openPaymentModal}>
                  <Plus className="mr-1.5 h-4 w-4" aria-hidden />
                  Record Payment
                </Button>
              </CardHeader>
              <CardContent>
                {payments.length === 0 ? (
                  <div className="py-10 text-center text-sm text-slate-500">
                    No payments recorded for this project yet.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wide text-slate-500">
                          <th className="py-2.5 pr-4">Receipt No.</th>
                          <th className="py-2.5 pr-4">Date</th>
                          <th className="py-2.5 pr-4">Milestone</th>
                          <th className="py-2.5 pr-4">Method &amp; Ref</th>
                          <th className="py-2.5 pr-4">Invoice</th>
                          <th className="py-2.5 pr-4 text-right">Amount (LKR)</th>
                          <th className="py-2.5 pr-4">Status</th>
                          <th className="py-2.5 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {payments.map((p) => {
                          const isVoid = p.status === "void";
                          return (
                            <tr key={p.id} className={isVoid ? "bg-red-50/30 text-slate-400" : "hover:bg-slate-50/70"}>
                              <td className="py-3 pr-4 align-top font-mono text-xs font-semibold text-slate-900">
                                <span className={isVoid ? "line-through text-slate-500" : ""}>{p.receipt_number}</span>
                              </td>
                              <td className="py-3 pr-4 align-top text-xs">{formatDate(p.payment_date)}</td>
                              <td className="py-3 pr-4 align-top text-xs font-medium">{MILESTONE_LABELS[p.milestone_type]}</td>
                              <td className="py-3 pr-4 align-top text-xs">
                                <div>{METHOD_LABELS[p.payment_method]}</div>
                                {p.reference_no && <div className="font-mono text-[11px] text-slate-500">{p.reference_no}</div>}
                              </td>
                              <td className="py-3 pr-4 align-top font-mono text-xs">
                                {p.invoice ? p.invoice.invoice_number : <span className="text-slate-400">Advance</span>}
                              </td>
                              <td
                                className={`py-3 pr-4 align-top text-right font-mono text-xs font-semibold tabular-nums ${
                                  isVoid ? "line-through text-slate-400" : "text-emerald-700"
                                }`}
                              >
                                {formatLKR(p.amount)}
                              </td>
                              <td className="py-3 pr-4 align-top text-xs">
                                {isVoid ? (
                                  <div>
                                    <span className="inline-flex rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[11px] font-medium text-red-700">
                                      Void
                                    </span>
                                    {p.void_reason && (
                                      <p className="mt-1 max-w-[180px] text-[11px] text-red-600">{p.void_reason}</p>
                                    )}
                                  </div>
                                ) : (
                                  <span className="inline-flex rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                                    Valid
                                  </span>
                                )}
                              </td>
                              <td className="py-3 align-top text-right">
                                <div className="flex flex-wrap justify-end gap-1.5">
                                  <Link href={`/payments/${p.id}/print`}>
                                    <Button size="sm" variant="outline">
                                      <Printer className="mr-1 h-3.5 w-3.5" aria-hidden />
                                      Print Receipt
                                    </Button>
                                  </Link>
                                  {!isVoid && (
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      className="border-red-200 text-red-700 hover:bg-red-50"
                                      onClick={() => {
                                        setVoidReason("");
                                        setVoidTarget({
                                          kind: "payment",
                                          id: p.id,
                                          label: `Receipt ${p.receipt_number} (${formatLKR(p.amount)})`,
                                        });
                                      }}
                                    >
                                      <Ban className="mr-1 h-3.5 w-3.5" aria-hidden />
                                      Void
                                    </Button>
                                  )}
                                </div>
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
          )}

          {/* TAB 2: Project Expenses */}
          {activeTab === "expenses" && (
            <div className="space-y-6">
              {/* Category breakdown pills */}
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {expenseTotalsByCategory.map(({ cat, total }) => (
                  <div key={cat} className="rounded-lg border bg-white px-4 py-3">
                    <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{CATEGORY_LABELS[cat]}</p>
                    <p className="mt-1 font-mono text-base font-semibold tabular-nums text-slate-900">{formatLKR(total)}</p>
                  </div>
                ))}
              </div>

              {/* Add Expense form */}
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">Log Project Expense</CardTitle>
                  <CardDescription>Record material, labor, transport, or other site costs against this project.</CardDescription>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleAddExpense} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
                    <div className="space-y-1.5">
                      <Label htmlFor="exp-cat">Category</Label>
                      <select
                        id="exp-cat"
                        value={expCategory}
                        onChange={(e) => setExpCategory(e.target.value as ExpenseCategory)}
                        className="h-8 w-full rounded-lg border border-input bg-white px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                      >
                        <option value="material">Material</option>
                        <option value="labor">Labor</option>
                        <option value="transport">Transport</option>
                        <option value="other">Other</option>
                      </select>
                    </div>

                    <div className="space-y-1.5 lg:col-span-2">
                      <Label htmlFor="exp-vendor">Vendor / Worker</Label>
                      <Input
                        id="exp-vendor"
                        value={expVendor}
                        onChange={(e) => setExpVendor(e.target.value)}
                        placeholder="e.g. Alumex PLC / Site Team"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="exp-bill">Bill / Voucher No.</Label>
                      <Input id="exp-bill" value={expBillNo} onChange={(e) => setExpBillNo(e.target.value)} placeholder="ALX-20931" />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="exp-date">Date</Label>
                      <Input id="exp-date" type="date" max={todayIso()} value={expDate} onChange={(e) => setExpDate(e.target.value)} required />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="exp-amount">Amount (Rs.)</Label>
                      <Input
                        id="exp-amount"
                        type="text"
                        inputMode="decimal"
                        value={expAmount}
                        onChange={(e) => setExpAmount(e.target.value)}
                        placeholder="0.00"
                        className="text-right font-mono"
                        required
                      />
                    </div>

                    <div className="space-y-1.5 sm:col-span-2 lg:col-span-5">
                      <Label htmlFor="exp-desc">Description</Label>
                      <Input
                        id="exp-desc"
                        value={expDesc}
                        onChange={(e) => setExpDesc(e.target.value)}
                        placeholder="Extrusions, tempered glass panels, site transport, labour…"
                      />
                    </div>

                    <div className="flex items-end">
                      <Button type="submit" className="w-full" disabled={savingExpense}>
                        {savingExpense && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden />}
                        Add Expense
                      </Button>
                    </div>
                  </form>
                </CardContent>
              </Card>

              {/* Expense list */}
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">Recorded Expenses</CardTitle>
                </CardHeader>
                <CardContent>
                  {expenses.length === 0 ? (
                    <p className="py-8 text-center text-sm text-slate-500">No expenses logged for this project yet.</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse text-left text-sm">
                        <thead>
                          <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wide text-slate-500">
                            <th className="py-2.5 pr-4">Date</th>
                            <th className="py-2.5 pr-4">Category</th>
                            <th className="py-2.5 pr-4">Vendor / Worker</th>
                            <th className="py-2.5 pr-4">Description</th>
                            <th className="py-2.5 pr-4">Bill No.</th>
                            <th className="py-2.5 pr-4 text-right">Amount (LKR)</th>
                            <th className="py-2.5 pr-4">Status</th>
                            <th className="py-2.5 text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {expenses.map((exp) => {
                            const isVoid = exp.status === "void";
                            return (
                              <tr key={exp.id} className={isVoid ? "bg-red-50/30 text-slate-400" : "hover:bg-slate-50/70"}>
                                <td className="py-3 pr-4 align-top text-xs">{formatDate(exp.expense_date)}</td>
                                <td className="py-3 pr-4 align-top">
                                  <Badge variant="outline" className="text-[11px] capitalize">
                                    {CATEGORY_LABELS[exp.category]}
                                  </Badge>
                                </td>
                                <td className="py-3 pr-4 align-top font-medium text-slate-900">
                                  {exp.vendor_or_worker || "—"}
                                </td>
                                <td className="py-3 pr-4 align-top text-xs text-slate-600">{exp.description || "—"}</td>
                                <td className="py-3 pr-4 align-top font-mono text-xs">{exp.bill_no || "—"}</td>
                                <td
                                  className={`py-3 pr-4 align-top text-right font-mono text-xs font-semibold tabular-nums ${
                                    isVoid ? "line-through text-slate-400" : "text-slate-900"
                                  }`}
                                >
                                  {formatLKR(exp.amount)}
                                </td>
                                <td className="py-3 pr-4 align-top text-xs">
                                  {isVoid ? (
                                    <div>
                                      <span className="inline-flex rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[11px] font-medium text-red-700">
                                        Void
                                      </span>
                                      {exp.void_reason && <p className="mt-1 text-[11px] text-red-600">{exp.void_reason}</p>}
                                    </div>
                                  ) : (
                                    <span className="inline-flex rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                                      Valid
                                    </span>
                                  )}
                                </td>
                                <td className="py-3 align-top text-right">
                                  {!isVoid && (
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      className="border-red-200 text-red-700 hover:bg-red-50"
                                      onClick={() => {
                                        setVoidReason("");
                                        setVoidTarget({
                                          kind: "expense",
                                          id: exp.id,
                                          label: `${CATEGORY_LABELS[exp.category]} expense (${formatLKR(exp.amount)})`,
                                        });
                                      }}
                                    >
                                      <Ban className="mr-1 h-3.5 w-3.5" aria-hidden />
                                      Void
                                    </Button>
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
            </div>
          )}
        </div>
      ) : (
        <Card>
          <CardContent className="p-6 text-sm text-slate-600">
            Financial payments, expenses, and profit figures are restricted to Owner and Accountant roles.
          </CardContent>
        </Card>
      )}

      {/* Record Payment Modal */}
      {payModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="record-payment-title"
        >
          <div className="w-full max-w-lg rounded-xl border bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between">
              <div>
                <h2 id="record-payment-title" className="text-lg font-semibold text-slate-900">
                  Record Milestone Payment
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Generates an official sequential receipt (<span className="font-mono">REC-YYYY-XXX</span>) and updates invoice balance atomically.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setPayModalOpen(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleRecordPayment} className="mt-4 space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="pay-invoice">Invoice</Label>
                <select
                  id="pay-invoice"
                  value={payInvoiceId}
                  onChange={(e) => handleInvoiceSelect(e.target.value)}
                  className="h-9 w-full rounded-lg border border-input bg-white px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <option value="">Advance Payment (Not linked to an invoice yet)</option>
                  {payableInvoices.map((inv) => (
                    <option key={inv.id} value={inv.id}>
                      {inv.invoice_number} — Outstanding: {formatLKR(inv.outstanding)} (Total {formatLKR(inv.total_amount)})
                    </option>
                  ))}
                </select>
                {selectedInvoice && (
                  <p className="text-xs text-slate-500">
                    Invoice Outstanding Balance: <strong className="font-mono text-slate-800">{formatLKR(selectedInvoice.outstanding)}</strong>
                  </p>
                )}
              </div>

              {/* Milestone quick pills */}
              <div className="space-y-1.5">
                <Label>Milestone Stage</Label>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {(["advance_50", "progress_30", "final_20", "custom"] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => handleMilestoneChange(m)}
                      className={`rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors ${
                        payMilestone === m
                          ? "border-slate-900 bg-slate-900 text-white"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      {MILESTONE_LABELS[m]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="pay-amount">Amount (Rs.)</Label>
                  <Input
                    id="pay-amount"
                    type="text"
                    inputMode="decimal"
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    placeholder="0.00"
                    className="font-mono text-base"
                    required
                  />
                  {toCents(payAmount) !== null && (
                    <p className="text-xs text-slate-500">{formatLKR(payAmount)}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="pay-date">Payment Date</Label>
                  <Input
                    id="pay-date"
                    type="date"
                    max={todayIso()}
                    value={payDate}
                    onChange={(e) => setPayDate(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="pay-method">Payment Method</Label>
                  <select
                    id="pay-method"
                    value={payMethod}
                    onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                    className="h-9 w-full rounded-lg border border-input bg-white px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    <option value="bank_transfer">Bank Transfer</option>
                    <option value="cheque">Cheque</option>
                    <option value="cash">Cash</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="pay-ref">
                    Reference No. {payMethod === "cash" ? "(optional)" : "*"}
                  </Label>
                  <Input
                    id="pay-ref"
                    value={payRef}
                    onChange={(e) => setPayRef(e.target.value)}
                    placeholder={payMethod === "cheque" ? "Cheque # & Bank" : "Bank transfer ref"}
                    required={payMethod !== "cash"}
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" disabled={savingPayment} onClick={() => setPayModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={savingPayment}>
                  {savingPayment && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />}
                  Issue Receipt
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Void Confirmation Modal */}
      {voidTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="void-dialog-title"
        >
          <div className="w-full max-w-md rounded-xl border bg-white p-6 shadow-xl">
            <h2 id="void-dialog-title" className="text-lg font-semibold text-red-700">
              Void Financial Record
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              You are voiding <strong>{voidTarget.label}</strong>. Financial records are never hard-deleted; this action is
              permanently recorded in the audit log and recalculates balances.
            </p>

            <div className="mt-4 space-y-1.5">
              <Label htmlFor="void-reason">Mandatory Void Reason *</Label>
              <Textarea
                id="void-reason"
                rows={3}
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                placeholder="e.g. Cheque returned / duplicate entry / incorrect invoice allocation…"
              />
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <Button type="button" variant="outline" disabled={voiding} onClick={() => setVoidTarget(null)}>
                Cancel
              </Button>
              <Button
                type="button"
                variant="destructive"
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
