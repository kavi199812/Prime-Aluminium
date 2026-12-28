"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Ban,
  Banknote,
  Briefcase,
  CheckCircle2,
  Clock,
  FileCheck2,
  FilePlus2,
  FileText,
  Loader2,
  Lock,
  Paperclip,
  Percent,
  Plus,
  Printer,
  Receipt,
  SlidersHorizontal,
  TrendingDown,
  TrendingUp,
  Wallet,
  X,
} from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { BillUploadBox, validateBillFile } from "@/components/bill-upload-box";
import { ExpenseBillsModal } from "@/components/expense-bills-modal";
import { MilestonesEditor } from "@/components/milestones-editor";
import { PROJECT_STATUS_MAP, ProjectStatusSelect } from "@/components/project-status-select";
import { WaiveDiscountModal } from "@/components/waive-discount-modal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api, getErrorMessage } from "@/lib/api";
import { formatDate, formatLKR } from "@/lib/formatters";
import {
  calculateStageAmount,
  DEFAULT_MILESTONES,
  fromCents,
  sumAmounts,
  toCents,
  type MilestoneStageDef,
} from "@/lib/money";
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
  salary: "Salary",
  utilities: "Utilities",
  rent: "Rent",
  other: "Other",
};

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function splitLKR(raw: string | number | null | undefined): { prefix: string; amount: string } {
  const formatted = formatLKR(raw);
  if (formatted.startsWith("-Rs. ")) {
    return { prefix: "-Rs.", amount: formatted.slice(5) };
  }
  if (formatted.startsWith("Rs. ")) {
    return { prefix: "Rs.", amount: formatted.slice(4) };
  }
  return { prefix: "Rs.", amount: formatted };
}

function MoneyValue({
  raw,
  className = "text-slate-900",
  prefixClassName = "text-slate-400",
}: {
  raw: string | number | null | undefined;
  className?: string;
  prefixClassName?: string;
}) {
  const { prefix, amount } = splitLKR(raw);
  return (
    <p className={`flex items-baseline gap-1.5 whitespace-nowrap font-sans text-2xl font-bold tracking-tight tabular-nums ${className}`}>
      <span className={`text-sm font-semibold ${prefixClassName}`}>{prefix}</span>
      <span>{amount}</span>
    </p>
  );
}

function ProjectDetailsHubInner() {
  const searchParams = useSearchParams();
  const id = searchParams.get("id");
  const { user } = useAuth();
  const canViewFinancials = user?.permissions.view_financials ?? false;
  const canCreateQuote = user?.role === "owner" || user?.role === "estimator";
  const canConvertQuote = user?.role === "owner" || user?.role === "accountant";

  const tabParam = searchParams.get("tab");
  const initialTab: "payments" | "expenses" | "documents" =
    tabParam === "expenses" ? "expenses" : tabParam === "documents" ? "documents" : canViewFinancials ? "payments" : "documents";
  const [activeTab, setActiveTab] = useState<"payments" | "expenses" | "documents">(initialTab);
  const [convertingQuoteId, setConvertingQuoteId] = useState<number | null>(null);
  const [approvingQuoteId, setApprovingQuoteId] = useState<number | null>(null);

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
  // selectedStageIdx: index into projectStages, or "custom"
  const [selectedStageIdx, setSelectedStageIdx] = useState<number | "custom">(0);
  const [customStageLabel, setCustomStageLabel] = useState<string>("");
  const [payAmount, setPayAmount] = useState<string>("");
  const [payDate, setPayDate] = useState<string>(todayIso());
  const [payMethod, setPayMethod] = useState<PaymentMethod>("bank_transfer");
  const [payRef, setPayRef] = useState<string>("");
  const [payWaiveRemaining, setPayWaiveRemaining] = useState(false);
  const [payDiscountReason, setPayDiscountReason] = useState("");
  const [savingPayment, setSavingPayment] = useState(false);

  // Settlement Discount / Waive-Off modal
  const [waiveInvoice, setWaiveInvoice] = useState<Invoice | null>(null);

  // Configure Milestone Stages modal / inline editor
  const [editingStages, setEditingStages] = useState(false);
  const [draftStages, setDraftStages] = useState<MilestoneStageDef[]>(DEFAULT_MILESTONES);
  const [savingStages, setSavingStages] = useState(false);

  // Add Expense form
  const [expCategory, setExpCategory] = useState<ExpenseCategory>("material");
  const [expVendor, setExpVendor] = useState("");
  const [expDesc, setExpDesc] = useState("");
  const [expBillNo, setExpBillNo] = useState("");
  const [expDate, setExpDate] = useState(todayIso());
  const [expAmount, setExpAmount] = useState("");
  const [expFiles, setExpFiles] = useState<File[]>([]);
  const [savingExpense, setSavingExpense] = useState(false);
  const [uploadingExpId, setUploadingExpId] = useState<number | null>(null);
  const [viewingBillsExpense, setViewingBillsExpense] = useState<Expense | null>(null);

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

  const projectStages = useMemo<MilestoneStageDef[]>(
    () => (project?.payment_milestones && project.payment_milestones.length > 0 ? project.payment_milestones : DEFAULT_MILESTONES),
    [project?.payment_milestones],
  );

  /** Zero-based indices of milestone stages that already have a valid (non-void) receipt. */
  const paidStageIndices = useMemo(() => {
    const valid = payments.filter((p) => p.status === "valid");
    const paid = new Set<number>();
    projectStages.forEach((stage, idx) => {
      const expected = `${stage.label} (${stage.percentage}%)`;
      const matched = valid.some((p) => {
        if (p.milestone_label) {
          return p.milestone_label === expected || p.milestone_label.startsWith(`${stage.label} (`);
        }
        return (
          (idx === 0 && p.milestone_type === "advance_50") ||
          (idx === 1 && p.milestone_type === "progress_30") ||
          (idx === 2 && p.milestone_type === "final_20")
        );
      });
      if (matched) paid.add(idx);
    });
    return paid;
  }, [payments, projectStages]);

  const payableInvoices = useMemo(
    () => invoices.filter((inv) => inv.status === "unpaid" || inv.status === "partial"),
    [invoices],
  );

  const isFullyPaid = useMemo(() => {
    if (!project) return false;
    const totalCents = toCents(project.total_value) ?? BigInt(0);
    const pendingCents = toCents(project.pending_receivable) ?? BigInt(0);
    return totalCents > BigInt(0) && pendingCents <= BigInt(0) && payableInvoices.length === 0;
  }, [project, payableInvoices.length]);

  const canRecordPayment = canViewFinancials && !isFullyPaid && project?.status !== "cancelled";

  const selectedInvoice = useMemo(
    () => invoices.find((inv) => String(inv.id) === payInvoiceId) ?? null,
    [invoices, payInvoiceId],
  );

  const computeStageSuggested = useCallback(
    (invoiceIdStr: string, stageIdx: number | "custom", stages: MilestoneStageDef[], currentInvoices: Invoice[], proj: Project | null) => {
      if (stageIdx === "custom") return "";
      const stage = stages[stageIdx];
      if (!stage) return "";
      const inv = currentInvoices.find((i) => String(i.id) === invoiceIdStr) ?? null;
      const baseTotal = inv?.total_amount ?? proj?.total_value ?? "0.00";
      return calculateStageAmount(baseTotal, stage.percentage, inv?.outstanding ?? null);
    },
    [],
  );

  const openPaymentModal = useCallback(
    (forcedInvoiceId?: number) => {
      const defaultInv = forcedInvoiceId
        ? String(forcedInvoiceId)
        : payableInvoices[0]
          ? String(payableInvoices[0].id)
          : "";
      const firstUnpaidIdx = projectStages.findIndex((_, idx) => !paidStageIndices.has(idx));
      const nextIdx: number | "custom" = forcedInvoiceId
        ? "custom"
        : firstUnpaidIdx !== -1
          ? firstUnpaidIdx
          : "custom";

      const targetInv = forcedInvoiceId ? invoices.find((i) => i.id === forcedInvoiceId) : null;

      setPayInvoiceId(defaultInv);
      setSelectedStageIdx(nextIdx);
      setCustomStageLabel(
        targetInv?.quotation?.is_variation && targetInv.quotation.variation_title
          ? `Variation: ${targetInv.quotation.variation_title}`
          : "",
      );
      setPayAmount(
        targetInv
          ? targetInv.outstanding
          : computeStageSuggested(defaultInv, nextIdx, projectStages, invoices, project),
      );
      setPayDate(todayIso());
      setPayMethod("bank_transfer");
      setPayRef("");
      setPayWaiveRemaining(false);
      setPayDiscountReason("");
      setEditingStages(false);
      setDraftStages(projectStages.map((s) => ({ ...s })));
      setPayModalOpen(true);
    },
    [payableInvoices, paidStageIndices, projectStages, computeStageSuggested, invoices, project],
  );

  async function handleApproveQuotation(q: Quotation) {
    setApprovingQuoteId(q.id);
    setError(null);
    try {
      await api.patch(`/quotations/${q.id}`, { status: "approved" });
      setBanner({ text: `${q.quote_number} approved. You can now convert it to an invoice.` });
      await load();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setApprovingQuoteId(null);
    }
  }

  async function handleConvertQuotation(q: Quotation) {
    setConvertingQuoteId(q.id);
    setError(null);
    try {
      const res = await api.post<{ data: Invoice }>(`/quotations/${q.id}/convert-to-invoice`, {
        issue_date: todayIso(),
      });
      setBanner({
        text: `Converted ${q.quote_number} to Invoice ${res.data.data.invoice_number} and updated Project Value.`,
      });
      await load();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setConvertingQuoteId(null);
    }
  }

  // Honor deep link from Dashboard (?tab=payments&action=record) only if payment is still due
  useEffect(() => {
    if (!loading && project && canRecordPayment && searchParams.get("action") === "record") {
      setActiveTab("payments");
      openPaymentModal();
    }
    // Run only once after initial project load
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, project?.id]);

  function handleStageSelect(nextIdx: number | "custom") {
    setSelectedStageIdx(nextIdx);
    if (nextIdx !== "custom") {
      setPayAmount(computeStageSuggested(payInvoiceId, nextIdx, projectStages, invoices, project));
    }
  }

  function handleInvoiceSelect(nextInvoiceId: string) {
    setPayInvoiceId(nextInvoiceId);
    if (selectedStageIdx !== "custom") {
      setPayAmount(computeStageSuggested(nextInvoiceId, selectedStageIdx, projectStages, invoices, project));
    }
  }

  async function handleSaveStages() {
    if (!project) return;
    setError(null);
    const totalPct = Math.round(draftStages.reduce((acc, s) => acc + (Number(s.percentage) || 0), 0) * 100) / 100;
    if (Math.abs(totalPct - 100) >= 0.005) {
      setError(`Stage percentages must total 100% (currently ${totalPct}%).`);
      return;
    }
    setSavingStages(true);
    try {
      const cleaned = draftStages.map((s) => ({
        label: s.label.trim(),
        percentage: Number(s.percentage),
        description: s.description?.trim() || null,
      }));
      const res = await api.patch<{ data: Project }>(`/projects/${project.id}/milestones`, {
        payment_milestones: cleaned,
      });
      setProject((prev) => (prev ? { ...prev, payment_milestones: res.data.data.payment_milestones } : prev));
      setEditingStages(false);
      const nextUnpaid = cleaned.findIndex((_, idx) => !paidStageIndices.has(idx));
      const pickIdx: number | "custom" = nextUnpaid !== -1 ? nextUnpaid : "custom";
      setSelectedStageIdx(pickIdx);
      setPayAmount(computeStageSuggested(payInvoiceId, pickIdx, cleaned, invoices, project));
      setBanner({ text: `Updated project payment schedule to ${cleaned.length} stage(s).` });
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSavingStages(false);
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

    const invoiceOutCents = selectedInvoice ? (toCents(selectedInvoice.outstanding) ?? BigInt(0)) : BigInt(0);
    const remainingAfterPayCents = selectedInvoice ? invoiceOutCents - amtCents : BigInt(0);
    const shouldWaiveRemaining = Boolean(selectedInvoice && payWaiveRemaining && remainingAfterPayCents > BigInt(0));

    if (shouldWaiveRemaining && payDiscountReason.trim().length < 5) {
      setError("Please enter a discount / waive-off reason (at least 5 characters).");
      return;
    }

    // Derive legacy enum value + exact custom milestone label for receipts & audit trail
    let milestoneType: MilestoneType = "custom";
    let milestoneLabel: string | null = customStageLabel.trim() || null;

    if (selectedStageIdx !== "custom") {
      const stage = projectStages[selectedStageIdx];
      if (stage) {
        milestoneLabel = `${stage.label} (${stage.percentage}%)`;
        if (projectStages.length === 3 && selectedStageIdx === 0 && stage.percentage === 50) milestoneType = "advance_50";
        else if (projectStages.length === 3 && selectedStageIdx === 1 && stage.percentage === 30) milestoneType = "progress_30";
        else if (projectStages.length === 3 && selectedStageIdx === 2 && stage.percentage === 20) milestoneType = "final_20";
      }
    }

    setSavingPayment(true);
    try {
      const res = await api.post<{ data: Payment }>("/payments", {
        project_id: project.id,
        invoice_id: payInvoiceId ? Number(payInvoiceId) : null,
        milestone_type: milestoneType,
        milestone_label: milestoneLabel,
        amount: payAmount.trim(),
        payment_date: payDate,
        payment_method: payMethod,
        reference_no: payRef.trim() || null,
        waive_remaining: shouldWaiveRemaining,
        discount_reason: shouldWaiveRemaining ? payDiscountReason.trim() : null,
      });
      const created = res.data.data;
      setPayModalOpen(false);
      setBanner({
        text: shouldWaiveRemaining
          ? `Receipt ${created.receipt_number} issued for ${formatLKR(created.amount)} and remaining ${formatLKR(fromCents(remainingAfterPayCents))} waived as settlement discount.`
          : `Receipt ${created.receipt_number} issued for ${formatLKR(created.amount)}.`,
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
      const formData = new FormData();
      formData.append("project_id", String(project.id));
      formData.append("category", expCategory);
      if (expVendor.trim()) formData.append("vendor_or_worker", expVendor.trim());
      if (expDesc.trim()) formData.append("description", expDesc.trim());
      if (expBillNo.trim()) formData.append("bill_no", expBillNo.trim());
      formData.append("expense_date", expDate);
      formData.append("amount", expAmount.trim());
      expFiles.forEach((f) => formData.append("attachments[]", f));

      await api.post("/expenses", formData);
      const count = expFiles.length;
      setExpVendor("");
      setExpDesc("");
      setExpBillNo("");
      setExpAmount("");
      setExpFiles([]);
      setBanner({
        text:
          count > 0
            ? `Project expense & ${count} supplier bill${count === 1 ? "" : "s"} saved; project profitability updated.`
            : "Project expense logged and project profitability updated.",
      });
      await load();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSavingExpense(false);
    }
  }

  async function handleAttachExpenseBill(expId: number, picked: File[]) {
    if (picked.length === 0) return;
    for (const f of picked) {
      const validationErr = validateBillFile(f);
      if (validationErr) {
        setError(validationErr);
        return;
      }
    }
    setUploadingExpId(expId);
    setError(null);
    try {
      const formData = new FormData();
      picked.forEach((f) => formData.append("attachments[]", f));
      await api.post(`/expenses/${expId}/attachments`, formData);
      setBanner({ text: `${picked.length} supplier bill${picked.length === 1 ? "" : "s"} attached.` });
      await load();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setUploadingExpId(null);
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
            <ProjectStatusSelect
              projectId={project.id}
              projectCode={project.project_code}
              value={project.status}
              size="md"
              onUpdated={(updated) => {
                setError(null);
                setProject(updated);
                setBanner({
                  text: `Project status updated to ${PROJECT_STATUS_MAP[updated.status].label}.`,
                });
              }}
              onError={(msg) => setError(msg)}
            />
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Client: <strong className="text-slate-900">{project.customer?.name ?? "—"}</strong>
            {project.customer?.phone ? ` · ${project.customer.phone}` : ""}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:justify-end">
          {canCreateQuote && project.status !== "cancelled" && (
            <Link href={`/quotations/new?project_id=${project.id}&variation=1`}>
              <Button variant="outline" size="sm" className="rounded-xl border-violet-200 bg-violet-50/70 text-[#6D4AE8] hover:bg-violet-100">
                <FilePlus2 className="mr-1.5 h-4 w-4" aria-hidden />
                Add Variation / Extra Work
              </Button>
            </Link>
          )}
          {quotations[0] && (
            <Link href={`/quotations/print?id=${quotations[0].id}`} target="_blank" rel="noopener noreferrer">
              <Button variant="outline" size="sm">
                <FileText className="mr-1.5 h-4 w-4" aria-hidden />
                {quotations[0].quote_number}
              </Button>
            </Link>
          )}
          {canViewFinancials && invoices[0] && (
            <Link href={`/invoices/print?id=${invoices[0].id}`} target="_blank" rel="noopener noreferrer">
              <Button variant="outline" size="sm">
                <Printer className="mr-1.5 h-4 w-4" aria-hidden />
                {invoices[0].invoice_number}
              </Button>
            </Link>
          )}
          {canRecordPayment ? (
            <Button size="sm" onClick={() => openPaymentModal()}>
              <Plus className="mr-1.5 h-4 w-4" aria-hidden />
              Record Payment
            </Button>
          ) : (
            canViewFinancials &&
            isFullyPaid && (
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700">
                <CheckCircle2 className="h-4 w-4" aria-hidden />
                Fully Paid
              </span>
            )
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
              <Link href={`/payments/print?id=${banner.receiptId}`} target="_blank" rel="noopener noreferrer">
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

      {/* Top Financial Summary Bento Cards (Net Profit & financial metrics hidden for estimator) */}
      {(() => {
        const totalCents = toCents(project.total_value) ?? BigInt(0);
        const discountCents = toCents(project.discount_amount) ?? BigInt(0);
        const netValueCents = toCents(project.net_value ?? project.total_value) ?? totalCents;
        const paidCents = toCents(project.paid_amount) ?? BigInt(0);
        const pendingCents = toCents(project.pending_receivable) ?? BigInt(0);
        const profitCents = toCents(project.net_profit) ?? BigInt(0);

        const paidPct =
          netValueCents > BigInt(0) && paidCents > BigInt(0)
            ? paidCents >= netValueCents
              ? 100
              : Number((paidCents * BigInt(100)) / netValueCents)
            : netValueCents === BigInt(0) && discountCents > BigInt(0)
              ? 100
              : 0;
        const marginPct =
          netValueCents > BigInt(0) ? (Number((profitCents * BigInt(1000)) / netValueCents) / 10).toFixed(1) : "0.0";
        const isSettled = totalCents > BigInt(0) && pendingCents <= BigInt(0);
        const validExpensesCount = expenses.filter((e) => e.status === "valid").length;
        const variationCount = quotations.filter((q) => q.is_variation).length;

        if (!canViewFinancials) {
          return (
            <div className="max-w-sm">
              <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Contract Value</span>
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-50 text-[#7C5CFA]">
                    <Briefcase className="h-4 w-4" aria-hidden />
                  </span>
                </div>
                <div className="mt-3">
                  <MoneyValue raw={project.total_value} />
                </div>
                <p className="mt-2 text-xs text-slate-500">
                  {quotations.length} quotation{quotations.length === 1 ? "" : "s"}
                  {variationCount > 0 ? ` · ${variationCount} variation${variationCount === 1 ? "" : "s"}` : ""}
                </p>
              </div>
            </div>
          );
        }

        return (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-6">
            {/* 1. Contract Value */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition-shadow hover:shadow-sm lg:col-span-2">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Contract Value</span>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-50 text-[#7C5CFA]">
                  <Briefcase className="h-4 w-4" aria-hidden />
                </span>
              </div>
              <div className="mt-3">
                <MoneyValue raw={project.total_value} />
              </div>
              {discountCents > BigInt(0) ? (
                <p className="mt-2.5 text-xs font-medium text-amber-700">
                  − {formatLKR(project.discount_amount)} waived · Net {formatLKR(project.net_value)}
                </p>
              ) : (
                <p className="mt-2.5 text-xs text-slate-500">
                  {quotations.length} quote{quotations.length === 1 ? "" : "s"} · {invoices.length} invoice
                  {invoices.length === 1 ? "" : "s"}
                  {variationCount > 0 ? ` · ${variationCount} variation${variationCount === 1 ? "" : "s"}` : ""}
                </p>
              )}
            </div>

            {/* 2. Total Paid + Collection Progress Bar */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition-shadow hover:shadow-sm lg:col-span-2">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Total Paid</span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      paidPct === 100 ? "bg-emerald-50 text-emerald-700" : "bg-violet-50 text-[#6D4AE8]"
                    }`}
                  >
                    {paidPct}%
                  </span>
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                    <Wallet className="h-4 w-4" aria-hidden />
                  </span>
                </span>
              </div>
              <div className="mt-3">
                <MoneyValue raw={project.paid_amount} className="text-emerald-700" prefixClassName="text-emerald-600/60" />
              </div>
              <div className="mt-3">
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full transition-all ${paidPct === 100 ? "bg-emerald-500" : "bg-[#7C5CFA]"}`}
                    style={{ width: `${paidPct}%` }}
                  />
                </div>
              </div>
            </div>

            {/* 3. Pending Receivable */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition-shadow hover:shadow-sm sm:col-span-2 lg:col-span-2">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Pending Receivable
                </span>
                <span
                  className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                    isSettled ? "bg-emerald-50 text-emerald-600" : "bg-amber-50 text-amber-600"
                  }`}
                >
                  {isSettled ? <CheckCircle2 className="h-4 w-4" aria-hidden /> : <Clock className="h-4 w-4" aria-hidden />}
                </span>
              </div>
              <div className="mt-3">
                <MoneyValue
                  raw={project.pending_receivable}
                  className={isSettled ? "text-emerald-700" : "text-amber-600"}
                  prefixClassName={isSettled ? "text-emerald-600/60" : "text-amber-600/60"}
                />
              </div>
              <p className="mt-2.5 text-xs text-slate-500">
                {isSettled ? (
                  <span className="font-medium text-emerald-700">All customer payments settled</span>
                ) : (
                  "Remaining balance due from client"
                )}
              </p>
            </div>

            {/* 4. Total Expenses */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition-shadow hover:shadow-sm lg:col-span-3">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Total Expenses</span>
                <span className="inline-flex items-center gap-2">
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                    {validExpensesCount} {validExpensesCount === 1 ? "entry" : "entries"}
                  </span>
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
                    <Banknote className="h-4 w-4" aria-hidden />
                  </span>
                </span>
              </div>
              <div className="mt-3">
                <MoneyValue raw={project.total_expenses} />
              </div>
              <p className="mt-2.5 text-xs text-slate-500">Material, labor, transport &amp; direct site costs</p>
            </div>

            {/* 5. Net Profit (Highlighted Card with Margin %) */}
            <div
              className={`rounded-2xl border p-5 shadow-xs transition-shadow hover:shadow-sm lg:col-span-3 ${
                isNegativeProfit
                  ? "border-rose-200/80 bg-gradient-to-br from-rose-50/80 via-white to-white"
                  : "border-emerald-200/80 bg-gradient-to-br from-emerald-50/80 via-white to-white"
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-600">Net Profit</span>
                <span className="inline-flex items-center gap-2">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      isNegativeProfit ? "bg-rose-100 text-rose-700" : "bg-emerald-100 text-emerald-700"
                    }`}
                  >
                    {marginPct}% margin
                  </span>
                  <span
                    className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                      isNegativeProfit ? "bg-rose-100 text-rose-600" : "bg-emerald-100 text-emerald-600"
                    }`}
                  >
                    {isNegativeProfit ? (
                      <TrendingDown className="h-4 w-4" aria-hidden />
                    ) : (
                      <TrendingUp className="h-4 w-4" aria-hidden />
                    )}
                  </span>
                </span>
              </div>
              <div className="mt-3">
                <MoneyValue
                  raw={project.net_profit}
                  className={isNegativeProfit ? "text-rose-600" : "text-emerald-700"}
                  prefixClassName={isNegativeProfit ? "text-rose-500/70" : "text-emerald-600/70"}
                />
              </div>
              <p className="mt-2.5 text-xs text-slate-500">Contract Value minus Total Expenses</p>
            </div>
          </div>
        );
      })()}

      {/* Scope summary for estimators & all roles */}
      {project.scope_summary && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-slate-600">Scope Summary</CardTitle>
          </CardHeader>
          <CardContent className="text-sm whitespace-pre-line text-slate-800">{project.scope_summary}</CardContent>
        </Card>
      )}

      {/* Tabs: Milestone Payments, Project Expenses (finance roles), and Quotations & Variations (all roles) */}
      <div className="space-y-4">
        <div role="tablist" aria-label="Project tabs" className="inline-flex flex-wrap rounded-xl bg-[#F4F5F8] p-1">
          {canViewFinancials && (
            <>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "payments"}
                onClick={() => setActiveTab("payments")}
                className={`flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-all sm:text-[13px] ${
                  activeTab === "payments"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                <Receipt className="h-4 w-4 text-[#7C5CFA]" aria-hidden />
                Milestone Payments ({payments.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "expenses"}
                onClick={() => setActiveTab("expenses")}
                className={`flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-all sm:text-[13px] ${
                  activeTab === "expenses"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                <Banknote className="h-4 w-4 text-[#7C5CFA]" aria-hidden />
                Project Expenses ({expenses.length})
              </button>
            </>
          )}
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "documents"}
            onClick={() => setActiveTab("documents")}
            className={`flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-all sm:text-[13px] ${
              activeTab === "documents"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            <FileText className="h-4 w-4 text-[#7C5CFA]" aria-hidden />
            Quotations &amp; Variations ({quotations.length})
          </button>
        </div>

        {/* TAB 1: Milestone Payments */}
        {canViewFinancials && activeTab === "payments" && (
          <Card>
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="text-base">Milestone Payments &amp; Receipts</CardTitle>
                <CardDescription>
                  Receipts are immutable once issued. Corrections require voiding with a mandatory reason.
                </CardDescription>
              </div>
              {canRecordPayment ? (
                <div className="flex flex-wrap items-center gap-2">
                  {payableInvoices.length > 0 && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setWaiveInvoice(payableInvoices[0]!)}
                      className="rounded-xl border-amber-200 bg-amber-50/70 text-amber-700 hover:bg-amber-100"
                    >
                      <Percent className="mr-1.5 h-3.5 w-3.5" aria-hidden />
                      Waive / Discount
                    </Button>
                  )}
                  <Button size="sm" onClick={() => openPaymentModal()}>
                    <Plus className="mr-1.5 h-4 w-4" aria-hidden />
                    Record Payment
                  </Button>
                </div>
              ) : (
                isFullyPaid && (
                  <span className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700">
                    <CheckCircle2 className="h-4 w-4" aria-hidden />
                    All Payments Settled
                  </span>
                )
              )}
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
                              <td className="py-3 pr-4 align-top text-xs font-medium">
                                {p.milestone_label || MILESTONE_LABELS[p.milestone_type]}
                              </td>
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
                                  <Link href={`/payments/print?id=${p.id}`} target="_blank" rel="noopener noreferrer">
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
          {canViewFinancials && activeTab === "expenses" && (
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

                    <div className="space-y-1.5 sm:col-span-2 lg:col-span-3">
                      <Label htmlFor="exp-desc">Description (Optional)</Label>
                      <Input
                        id="exp-desc"
                        value={expDesc}
                        onChange={(e) => setExpDesc(e.target.value)}
                        placeholder="Short note (or just attach the supplier bill photo/PDF)…"
                      />
                    </div>

                    <div className="space-y-1.5 sm:col-span-2 lg:col-span-2">
                      <Label>Supplier Bills / Invoices (Photos or PDFs)</Label>
                      <BillUploadBox files={expFiles} onChange={setExpFiles} onError={(m) => setError(m)} compact />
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
                                <td className="py-3 pr-4 align-top font-mono text-xs">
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
                                    <div className="flex flex-wrap justify-end gap-1.5">
                                      <label className="inline-flex h-8 cursor-pointer items-center rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:border-violet-300 hover:bg-violet-50 hover:text-[#6D4AE8]">
                                        {uploadingExpId === exp.id ? (
                                          <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" aria-hidden />
                                        ) : (
                                          <Paperclip className="mr-1 h-3.5 w-3.5" aria-hidden />
                                        )}
                                        {(exp.attachments_count ?? 0) > 0 ? "+ Bill" : "Attach Bills"}
                                        <input
                                          type="file"
                                          multiple
                                          accept="image/jpeg,image/png,image/webp,application/pdf"
                                          disabled={uploadingExpId === exp.id}
                                          onChange={(e) => {
                                            const picked = Array.from(e.target.files ?? []);
                                            e.target.value = "";
                                            void handleAttachExpenseBill(exp.id, picked);
                                          }}
                                          className="sr-only"
                                        />
                                      </label>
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
            </div>
          )}

          {/* TAB 3: Quotations, Variations & Linked Invoices */}
          {activeTab === "documents" && (
            <div className="space-y-6">
              <Card>
                <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <CardTitle className="text-base">Quotations &amp; Variation Orders</CardTitle>
                    <CardDescription>
                      Original contract quotation plus any additional variation work added during the project.
                    </CardDescription>
                  </div>
                  {canCreateQuote && project.status !== "cancelled" && (
                    <Link href={`/quotations/new?project_id=${project.id}&variation=1`}>
                      <Button size="sm" className="rounded-xl bg-[#7C5CFA] text-white hover:bg-[#6D4AE8]">
                        <FilePlus2 className="mr-1.5 h-4 w-4" aria-hidden />
                        Add Variation / Extra Work
                      </Button>
                    </Link>
                  )}
                </CardHeader>
                <CardContent>
                  {quotations.length === 0 ? (
                    <p className="py-8 text-center text-sm text-slate-500">No quotations linked to this project yet.</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse text-left text-sm">
                        <thead>
                          <tr className="border-b border-[#ECEFF5] text-xs font-semibold uppercase tracking-wide text-slate-400">
                            <th className="py-2.5 pr-4">Quote No.</th>
                            <th className="py-2.5 pr-4">Type &amp; Description</th>
                            <th className="py-2.5 pr-4">Date</th>
                            <th className="py-2.5 pr-4 text-right">Amount (LKR)</th>
                            <th className="py-2.5 pr-4">Status</th>
                            <th className="py-2.5 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#F3F4F8]">
                          {quotations.map((q) => (
                            <tr key={q.id} className="hover:bg-[#FAFBFD]">
                              <td className="py-3 pr-4 whitespace-nowrap font-mono text-xs font-semibold text-slate-900">
                                {q.quote_number}
                              </td>
                              <td className="py-3 pr-4">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span
                                    className={`inline-flex rounded-lg px-2 py-0.5 text-[11px] font-semibold ${
                                      q.is_variation
                                        ? "bg-violet-50 text-[#6D4AE8]"
                                        : "bg-slate-100 text-slate-700"
                                    }`}
                                  >
                                    {q.is_variation ? "Variation" : "Original Contract"}
                                  </span>
                                  {q.variation_title && (
                                    <span className="text-xs font-medium text-slate-800">{q.variation_title}</span>
                                  )}
                                </div>
                              </td>
                              <td className="py-3 pr-4 whitespace-nowrap text-xs text-slate-600">{formatDate(q.issue_date)}</td>
                              <td className="py-3 pr-4 text-right whitespace-nowrap font-mono text-xs font-semibold text-slate-900 tabular-nums">
                                {formatLKR(q.total_amount)}
                              </td>
                              <td className="py-3 pr-4 whitespace-nowrap text-xs capitalize">
                                <Badge variant="outline" className="text-[11px]">
                                  {q.status}
                                </Badge>
                              </td>
                              <td className="py-3 text-right whitespace-nowrap">
                                <div className="flex flex-wrap justify-end gap-1.5">
                                  <Link href={`/quotations/print?id=${q.id}`} target="_blank" rel="noopener noreferrer">
                                    <Button size="sm" variant="outline" className="h-8 rounded-xl text-xs">
                                      <Printer className="mr-1 h-3.5 w-3.5" aria-hidden />
                                      Print
                                    </Button>
                                  </Link>
                                  {canCreateQuote && (q.status === "draft" || q.status === "sent") && (
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      disabled={approvingQuoteId === q.id}
                                      onClick={() => void handleApproveQuotation(q)}
                                      className="h-8 rounded-xl border-emerald-200 text-xs text-emerald-700 hover:bg-emerald-50"
                                    >
                                      {approvingQuoteId === q.id ? (
                                        <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
                                      ) : (
                                        <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
                                      )}
                                      Approve
                                    </Button>
                                  )}
                                  {canConvertQuote && q.status === "approved" && !q.invoice && (
                                    <Button
                                      size="sm"
                                      disabled={convertingQuoteId === q.id}
                                      onClick={() => void handleConvertQuotation(q)}
                                      className="h-8 rounded-xl bg-[#7C5CFA] text-xs text-white hover:bg-[#6D4AE8]"
                                    >
                                      {convertingQuoteId === q.id ? (
                                        <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />
                                      ) : (
                                        <FileCheck2 className="mr-1 h-3.5 w-3.5" />
                                      )}
                                      Convert to Invoice
                                    </Button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </CardContent>
              </Card>

              {canViewFinancials && (
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base">Issued Invoices ({invoices.length})</CardTitle>
                    <CardDescription>
                      Original &amp; variation invoices. Each invoice tracks its own balance independently.
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    {invoices.length === 0 ? (
                      <p className="py-6 text-center text-sm text-slate-500">No invoices issued yet.</p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full border-collapse text-left text-sm">
                          <thead>
                            <tr className="border-b border-[#ECEFF5] text-xs font-semibold uppercase tracking-wide text-slate-400">
                              <th className="py-2.5 pr-4">Invoice No.</th>
                              <th className="py-2.5 pr-4">Date</th>
                              <th className="py-2.5 pr-4 text-right">Total</th>
                              <th className="py-2.5 pr-4 text-right">Paid</th>
                              <th className="py-2.5 pr-4 text-right">Outstanding</th>
                              <th className="py-2.5 pr-4">Status</th>
                              <th className="py-2.5 text-right">Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#F3F4F8]">
                            {invoices.map((inv) => (
                              <tr key={inv.id} className="hover:bg-[#FAFBFD]">
                                <td className="py-3 pr-4 whitespace-nowrap font-mono text-xs font-semibold text-slate-900">
                                  <div>{inv.invoice_number}</div>
                                  {inv.quotation?.is_variation && (
                                    <span className="mt-0.5 inline-flex rounded bg-violet-50 px-1.5 py-0.5 text-[10px] font-semibold text-[#6D4AE8]">
                                      Variation{inv.quotation.variation_title ? `: ${inv.quotation.variation_title}` : ""}
                                    </span>
                                  )}
                                </td>
                                <td className="py-3 pr-4 whitespace-nowrap text-xs text-slate-600">{formatDate(inv.issue_date)}</td>
                                <td className="py-3 pr-4 text-right whitespace-nowrap font-mono text-xs font-medium tabular-nums">
                                  <div>{formatLKR(inv.total_amount)}</div>
                                  {(toCents(inv.discount_amount) ?? BigInt(0)) > BigInt(0) && (
                                    <div
                                      title={inv.discount_reason ?? undefined}
                                      className="mt-0.5 text-[11px] font-medium text-amber-600"
                                    >
                                      − {formatLKR(inv.discount_amount)} waived
                                    </div>
                                  )}
                                </td>
                                <td className="py-3 pr-4 text-right whitespace-nowrap font-mono text-xs text-emerald-700 tabular-nums">
                                  {formatLKR(inv.paid_amount)}
                                </td>
                                <td className="py-3 pr-4 text-right whitespace-nowrap font-mono text-xs font-semibold text-amber-700 tabular-nums">
                                  {formatLKR(inv.outstanding)}
                                </td>
                                <td className="py-3 pr-4 whitespace-nowrap text-xs capitalize">
                                  <Badge variant="outline" className="text-[11px]">
                                    {inv.status}
                                  </Badge>
                                </td>
                                <td className="py-3 text-right whitespace-nowrap">
                                  <div className="flex justify-end gap-1.5">
                                    <Link href={`/invoices/print?id=${inv.id}`} target="_blank" rel="noopener noreferrer">
                                      <Button size="sm" variant="outline" className="h-8 rounded-xl text-xs">
                                        <Printer className="mr-1 h-3.5 w-3.5" aria-hidden />
                                        Print A4
                                      </Button>
                                    </Link>
                                    {(inv.status === "unpaid" || inv.status === "partial") && (
                                      <>
                                        <Button
                                          size="sm"
                                          variant="outline"
                                          onClick={() => setWaiveInvoice(inv)}
                                          className="h-8 rounded-xl border-amber-200 bg-amber-50/70 text-xs text-amber-700 hover:bg-amber-100"
                                        >
                                          <Percent className="mr-1 h-3.5 w-3.5" aria-hidden />
                                          Waive
                                        </Button>
                                        <Button
                                          size="sm"
                                          onClick={() => openPaymentModal(inv.id)}
                                          className="h-8 rounded-xl bg-[#7C5CFA] text-xs text-white hover:bg-[#6D4AE8]"
                                        >
                                          Pay Invoice
                                        </Button>
                                      </>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}
            </div>
          )}
        </div>

      {/* Record Payment Modal */}
      {payModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="record-payment-title"
        >
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border bg-white p-6 shadow-xl">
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

              {/* Dynamic Milestone Stage selector + inline Edit Stages */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label>Milestone Stage ({projectStages.length} stages configured)</Label>
                  <button
                    type="button"
                    onClick={() => {
                      setDraftStages(projectStages.map((s) => ({ ...s })));
                      setEditingStages((v) => !v);
                    }}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#7C5CFA] hover:underline"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden />
                    {editingStages ? "Close Editor" : "Edit Stages"}
                  </button>
                </div>

                {editingStages ? (
                  <div className="rounded-xl border border-violet-200 bg-violet-50/30 p-3 space-y-3">
                    <MilestonesEditor
                      stages={draftStages}
                      onChange={setDraftStages}
                      previewTotal={selectedInvoice?.total_amount ?? project.total_value}
                      lockedIndices={paidStageIndices}
                    />
                    <div className="flex justify-end gap-2">
                      <Button type="button" size="sm" variant="outline" className="h-8 rounded-xl text-xs" onClick={() => setEditingStages(false)}>
                        Cancel
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        disabled={savingStages}
                        className="h-8 rounded-xl bg-[#7C5CFA] text-xs text-white hover:bg-[#6D4AE8]"
                        onClick={() => void handleSaveStages()}
                      >
                        {savingStages && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" aria-hidden />}
                        Save Stages
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {projectStages.map((stage, idx) => {
                      const isPaid = paidStageIndices.has(idx);
                      return (
                        <button
                          key={`${stage.label}-${idx}`}
                          type="button"
                          disabled={isPaid}
                          title={isPaid ? "Already paid and locked" : undefined}
                          onClick={() => handleStageSelect(idx)}
                          className={`rounded-xl border px-2.5 py-2 text-left text-xs font-semibold transition-all ${
                            isPaid
                              ? "cursor-not-allowed border-emerald-200 bg-emerald-50/70 text-emerald-800 opacity-85"
                              : selectedStageIdx === idx
                                ? "border-[#7C5CFA] bg-[#7C5CFA] text-white shadow-xs"
                                : "border-slate-200 bg-white text-slate-700 hover:border-violet-300 hover:bg-violet-50/40"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="truncate">{stage.label}</span>
                            {isPaid && <Lock className="h-3 w-3 shrink-0 text-emerald-600" aria-hidden />}
                          </div>
                          <div
                            className={`text-[11px] font-medium ${
                              isPaid
                                ? "text-emerald-700"
                                : selectedStageIdx === idx
                                  ? "text-violet-100"
                                  : "text-slate-400"
                            }`}
                          >
                            {isPaid ? `Paid · ${stage.percentage}%` : `Stage ${idx + 1} · ${stage.percentage}%`}
                          </div>
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => handleStageSelect("custom")}
                      className={`rounded-xl border px-2.5 py-2 text-left text-xs font-semibold transition-all ${
                        selectedStageIdx === "custom"
                          ? "border-slate-900 bg-slate-900 text-white shadow-xs"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      <div>Custom Amount</div>
                      <div className={`text-[11px] font-medium ${selectedStageIdx === "custom" ? "text-slate-300" : "text-slate-400"}`}>
                        Any stage / part pay
                      </div>
                    </button>
                  </div>
                )}

                {selectedStageIdx === "custom" && !editingStages && (
                  <Input
                    value={customStageLabel}
                    onChange={(e) => setCustomStageLabel(e.target.value)}
                    placeholder="Optional stage label (e.g. Stage 4 - Glass Fitting, Retention Release)"
                    className="h-9 rounded-xl text-xs"
                  />
                )}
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

              {/* Optional 1-Step Settlement Discount / Waive Remaining Balance */}
              {(() => {
                if (!selectedInvoice) return null;
                const amtC = toCents(payAmount);
                const outC = toCents(selectedInvoice.outstanding) ?? BigInt(0);
                if (amtC === null || amtC <= BigInt(0) || amtC >= outC) return null;
                const remFormatted = formatLKR(fromCents(outC - amtC));
                return (
                  <div className="rounded-xl border border-amber-200/80 bg-amber-50/50 p-3.5 space-y-2.5">
                    <label className="flex cursor-pointer items-start gap-2.5 text-xs">
                      <input
                        type="checkbox"
                        checked={payWaiveRemaining}
                        onChange={(e) => setPayWaiveRemaining(e.target.checked)}
                        className="mt-0.5 h-4 w-4 rounded border-amber-400 text-amber-600 focus:ring-amber-500"
                      />
                      <span>
                        <strong className="text-amber-900">
                          Waive remaining {remFormatted} as settlement discount
                        </strong>
                        <span className="mt-0.5 block text-[11px] text-amber-800/80">
                          Closes {selectedInvoice.invoice_number} as Paid without inflating cash collected.
                        </span>
                      </span>
                    </label>
                    {payWaiveRemaining && (
                      <div className="space-y-1.5 pl-6">
                        <div className="flex flex-wrap gap-1.5">
                          {[
                            "Final settlement discount agreed with customer",
                            "Goodwill balance waive-off",
                          ].map((chip) => (
                            <button
                              key={chip}
                              type="button"
                              onClick={() => setPayDiscountReason(chip)}
                              className="rounded-md border border-amber-200 bg-white px-2 py-0.5 text-[11px] text-amber-800 hover:bg-amber-100"
                            >
                              {chip}
                            </button>
                          ))}
                        </div>
                        <Input
                          value={payDiscountReason}
                          onChange={(e) => setPayDiscountReason(e.target.value)}
                          placeholder="Mandatory discount / waive-off reason *"
                          className="h-8 bg-white text-xs"
                          required
                        />
                      </div>
                    )}
                  </div>
                );
              })()}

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

      <WaiveDiscountModal
        invoice={waiveInvoice}
        onClose={() => setWaiveInvoice(null)}
        onApplied={(updated) => {
          setWaiveInvoice(null);
          setBanner({
            text: `Settlement discount applied to ${updated.invoice_number}. New outstanding balance: ${formatLKR(updated.outstanding)}.`,
          });
          void load();
        }}
      />

      <ExpenseBillsModal
        expense={viewingBillsExpense}
        onClose={() => setViewingBillsExpense(null)}
        onExpenseUpdated={(updated) => {
          setViewingBillsExpense(updated);
          setExpenses((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
        }}
      />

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

export default function ProjectDetailsHubPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center py-20 text-slate-500">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#7C5CFA]" aria-hidden />
          Loading project hub…
        </div>
      }
    >
      <ProjectDetailsHubInner />
    </Suspense>
  );
}
