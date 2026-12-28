"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  Loader2,
  Plus,
  Printer,
  SlidersHorizontal,
  Trash2,
  UserPlus,
} from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { MilestonesEditor } from "@/components/milestones-editor";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api, getErrorMessage } from "@/lib/api";
import { formatLKR } from "@/lib/formatters";
import {
  computeStageAmounts,
  DEFAULT_MILESTONES,
  multiplyAmount,
  sumAmounts,
  toCents,
  type MilestoneStageDef,
} from "@/lib/money";
import type { Customer, PaginatedResponse, Project, Quotation } from "@/types/models";

type BuilderMode = "quick_word" | "detailed";

interface LineItemDraft {
  id: string;
  dwg_no: string;
  area: string;
  description: string;
  pricing_mode: "rate" | "fixed";
  unit: string;
  qty: string;
  rate: string;
  fixed_amount: string;
}

const DEFAULT_TERMS = "";

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function plusDaysIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function makeRow(): LineItemDraft {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    dwg_no: "",
    area: "",
    description: "",
    pricing_mode: "rate",
    unit: "Sq.ft",
    qty: "1",
    rate: "",
    fixed_amount: "",
  };
}

function NewQuotationInner() {
  const { user } = useAuth();
  const searchParams = useSearchParams();
  const canCreate = user?.role === "owner" || user?.role === "estimator";

  const preselectedProjectId = searchParams.get("project_id") ?? "";
  const preselectedVariation = searchParams.get("variation") === "1";

  const [mode, setMode] = useState<BuilderMode>("detailed");
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loadingRefs, setLoadingRefs] = useState(true);

  // Project / Customer selection (auto-switches to Existing Project if ?project_id=... is present)
  const [projectMode, setProjectMode] = useState<"new" | "existing">(preselectedProjectId ? "existing" : "new");
  const [customerId, setCustomerId] = useState<string>("");
  const [existingProjectId, setExistingProjectId] = useState<string>(preselectedProjectId);
  const [projectTitle, setProjectTitle] = useState("");
  const [isVariation, setIsVariation] = useState<boolean>(preselectedVariation);
  const [variationTitle, setVariationTitle] = useState<string>("");

  // Quick customer inline creator
  const [showNewCustomer, setShowNewCustomer] = useState(false);
  const [newCustomer, setNewCustomer] = useState({ name: "", phone: "", email: "", address: "" });
  const [creatingCustomer, setCreatingCustomer] = useState(false);

  // Common quotation fields
  const [issueDate, setIssueDate] = useState(todayIso());
  const [validUntil, setValidUntil] = useState(plusDaysIso(30));
  const [status, setStatus] = useState<"draft" | "sent">("draft");
  const [terms, setTerms] = useState(DEFAULT_TERMS);

  // Quick Log (Word Quotation) fields
  const [scopeSummary, setScopeSummary] = useState("");
  const [lumpSumAmount, setLumpSumAmount] = useState("");

  // Detailed Builder items
  const [items, setItems] = useState<LineItemDraft[]>([makeRow()]);

  // Customizable payment milestone stages
  const [stages, setStages] = useState<MilestoneStageDef[]>(DEFAULT_MILESTONES);
  const [editingStages, setEditingStages] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<Quotation | null>(null);

  const loadRefs = useCallback(async () => {
    setLoadingRefs(true);
    try {
      const [cRes, pRes] = await Promise.all([
        api.get<PaginatedResponse<Customer>>("/customers"),
        api.get<PaginatedResponse<Project>>("/projects"),
      ]);
      setCustomers(cRes.data.data);
      setProjects(pRes.data.data);
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setLoadingRefs(false);
    }
  }, []);

  useEffect(() => {
    void loadRefs();
  }, [loadRefs]);

  const rowAmounts = useMemo(
    () =>
      items.map((row) =>
        row.pricing_mode === "fixed"
          ? toCents(row.fixed_amount) !== null
            ? row.fixed_amount
            : "0.00"
          : multiplyAmount(row.qty, row.rate),
      ),
    [items],
  );
  const detailedTotal = useMemo(() => sumAmounts(rowAmounts), [rowAmounts]);
  const previewTotal = mode === "quick_word" ? (toCents(lumpSumAmount) !== null ? lumpSumAmount : "0.00") : detailedTotal;
  const stageAmounts = useMemo(() => computeStageAmounts(previewTotal, stages), [previewTotal, stages]);

  function updateRow(id: string, field: keyof Omit<LineItemDraft, "id">, value: string) {
    setItems((prev) =>
      prev.map((r) => {
        if (r.id !== id) return r;
        if (field === "pricing_mode") {
          const nextMode = value as "rate" | "fixed";
          return {
            ...r,
            pricing_mode: nextMode,
            unit: nextMode === "fixed" ? (r.unit === "Sq.ft" || r.unit === "sqft" ? "UNIT" : r.unit) : "Sq.ft",
          };
        }
        return { ...r, [field]: value };
      }),
    );
  }

  function removeRow(id: string) {
    setItems((prev) => (prev.length > 1 ? prev.filter((r) => r.id !== id) : prev));
  }

  async function handleCreateCustomer() {
    if (!newCustomer.name.trim()) {
      setError("Customer name is required.");
      return;
    }
    setCreatingCustomer(true);
    setError(null);
    try {
      const res = await api.post<{ data: Customer }>("/customers", {
        name: newCustomer.name.trim(),
        phone: newCustomer.phone.trim() || null,
        email: newCustomer.email.trim() || null,
        address: newCustomer.address.trim() || null,
      });
      const added = res.data.data;
      setCustomers((prev) => [...prev, added].sort((a, b) => a.name.localeCompare(b.name)));
      setCustomerId(String(added.id));
      setNewCustomer({ name: "", phone: "", email: "", address: "" });
      setShowNewCustomer(false);
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setCreatingCustomer(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    // Client-side pre-validation before hitting the server
    if (projectMode === "existing") {
      if (!existingProjectId) {
        setError("Select an existing project.");
        return;
      }
    } else {
      if (!customerId) {
        setError("Select or create a customer.");
        return;
      }
      if (!projectTitle.trim()) {
        setError("Enter a project title.");
        return;
      }
    }

    if (mode === "quick_word") {
      if (!scopeSummary.trim()) {
        setError("Enter a scope summary for the Word quotation.");
        return;
      }
      const cents = toCents(lumpSumAmount);
      if (cents === null || cents <= BigInt(0)) {
        setError("Enter a valid lump-sum total amount greater than Rs. 0.00.");
        return;
      }
    } else {
      if (items.length === 0) {
        setError("Add at least one line item.");
        return;
      }
      for (let i = 0; i < items.length; i++) {
        const r = items[i]!;
        if (!r.description.trim()) {
          setError(`Row #${i + 1}: Description is required.`);
          return;
        }
        if (r.pricing_mode === "fixed") {
          const amt = toCents(r.fixed_amount);
          if (amt === null || amt <= BigInt(0)) {
            setError(`Row #${i + 1}: Enter a Total Value greater than 0.`);
            return;
          }
        } else {
          const q = toCents(r.qty);
          const rate = toCents(r.rate);
          if (q === null || q <= BigInt(0)) {
            setError(`Row #${i + 1}: Qty must be greater than 0.`);
            return;
          }
          if (rate === null || rate <= BigInt(0)) {
            setError(`Row #${i + 1}: Rate must be greater than 0.`);
            return;
          }
        }
      }
    }

    setSubmitting(true);
    try {
      let projectId = Number(existingProjectId);

      const totalPct = Math.round(stages.reduce((acc, s) => acc + (Number(s.percentage) || 0), 0) * 100) / 100;
      if (Math.abs(totalPct - 100) >= 0.005) {
        setError(`Payment milestone stages must total 100% (currently ${totalPct}%).`);
        setSubmitting(false);
        return;
      }

      const cleanedStages = stages.map((s) => ({
        label: s.label.trim(),
        percentage: Number(s.percentage),
        description: s.description?.trim() || null,
      }));

      if (projectMode === "new") {
        const projRes = await api.post<{ data: Project }>("/projects", {
          customer_id: Number(customerId),
          title: projectTitle.trim(),
          scope_summary: mode === "quick_word" ? scopeSummary.trim() : null,
          payment_milestones: cleanedStages,
        });
        projectId = projRes.data.data.id;
        setProjects((prev) => [projRes.data.data, ...prev]);
      } else if (editingStages) {
        await api.patch(`/projects/${projectId}/milestones`, {
          payment_milestones: cleanedStages,
        });
      }

      const variationFields =
        projectMode === "existing" && isVariation
          ? { is_variation: true, variation_title: variationTitle.trim() || null }
          : { is_variation: false, variation_title: null };

      const payload =
        mode === "quick_word"
          ? {
              project_id: projectId,
              issue_date: issueDate,
              valid_until: validUntil || null,
              is_external_word: true,
              ...variationFields,
              status,
              terms_conditions: terms.trim() || null,
              scope_summary: scopeSummary.trim(),
              total_amount: lumpSumAmount.trim(),
            }
          : {
              project_id: projectId,
              issue_date: issueDate,
              valid_until: validUntil || null,
              is_external_word: false,
              ...variationFields,
              status,
              terms_conditions: terms.trim() || null,
              items: items.map((r) =>
                r.pricing_mode === "fixed"
                  ? {
                      dwg_no: r.dwg_no.trim() || null,
                      area: r.area.trim() || null,
                      description: r.description.trim(),
                      unit: r.unit.trim() || null,
                      qty: r.qty.trim() && (toCents(r.qty) ?? BigInt(0)) > BigInt(0) ? r.qty.trim() : "0",
                      rate: "0",
                      amount: r.fixed_amount.trim(),
                    }
                  : {
                      dwg_no: r.dwg_no.trim() || null,
                      area: r.area.trim() || null,
                      description: r.description.trim(),
                      unit: r.unit.trim() || null,
                      qty: r.qty.trim(),
                      rate: r.rate.trim(),
                    },
              ),
            };

      const quoteRes = await api.post<{ data: Quotation }>("/quotations", payload);
      setCreated(quoteRes.data.data);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  function resetForm() {
    setCreated(null);
    setProjectTitle("");
    setScopeSummary("");
    setLumpSumAmount("");
    setItems([makeRow()]);
    setError(null);
  }

  if (!canCreate) {
    return (
      <div className="space-y-4">
        <Link href="/quotations" className="inline-flex items-center text-sm text-slate-600 hover:text-slate-900">
          <ArrowLeft className="mr-1.5 h-4 w-4" aria-hidden />
          Back to Quotations
        </Link>
        <div className="rounded-lg border bg-white p-8 text-center text-sm text-slate-600">
          Only Owners and Estimators can create new quotations.
        </div>
      </div>
    );
  }

  if (created) {
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <Card className="border-emerald-200 bg-emerald-50/40">
          <CardHeader>
            <div className="flex items-center gap-2 text-emerald-700">
              <CheckCircle2 className="h-6 w-6" aria-hidden />
              <CardTitle>Quotation Created</CardTitle>
            </div>
            <CardDescription>
              Sequential number assigned atomically and logged in the audit trail.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-lg border bg-white p-5">
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500">Generated Quote Number</p>
              <p className="mt-1 font-mono text-3xl font-bold tracking-tight text-slate-900">{created.quote_number}</p>
              <div className="mt-4 grid grid-cols-2 gap-3 border-t pt-3 text-sm">
                <div>
                  <span className="text-slate-500">Mode: </span>
                  <span className="font-medium">{created.is_external_word ? "Quick Log (Word)" : "Detailed Builder"}</span>
                </div>
                <div className="text-right">
                  <span className="text-slate-500">Total: </span>
                  <span className="font-semibold tabular-nums">{formatLKR(created.total_amount)}</span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Link href={`/quotations/print?id=${created.id}`} target="_blank" rel="noopener noreferrer">
                <Button>
                  <Printer className="mr-2 h-4 w-4" aria-hidden />
                  Open A4 Print / PDF
                </Button>
              </Link>
              <Link href={`/projects/view?id=${created.project_id}&tab=documents`}>
                <Button variant="outline">Open Project Hub</Button>
              </Link>
              <Button variant="outline" onClick={resetForm}>
                <Plus className="mr-2 h-4 w-4" aria-hidden />
                Create Another
              </Button>
              <Link href="/quotations">
                <Button variant="ghost">All Quotations</Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link href="/quotations" className="mb-1 inline-flex items-center text-xs font-medium text-slate-500 hover:text-slate-800">
            <ArrowLeft className="mr-1 h-3.5 w-3.5" aria-hidden />
            Back to Quotations
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">New Quotation</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Log an external Word quotation for an instant quote number, or build a full itemized BOQ quotation.
          </p>
        </div>

        {/* Mode Toggle Switch */}
        <div
          role="tablist"
          aria-label="Quotation entry mode"
          className="inline-grid grid-cols-2 rounded-lg border border-slate-200 bg-slate-100 p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === "detailed"}
            onClick={() => setMode("detailed")}
            className={`flex items-center justify-center gap-2 rounded-md px-3.5 py-2 text-xs font-semibold transition-all sm:text-sm ${
              mode === "detailed"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <FileSpreadsheet className="h-4 w-4" aria-hidden />
            Detailed Builder
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "quick_word"}
            onClick={() => setMode("quick_word")}
            className={`flex items-center justify-center gap-2 rounded-md px-3.5 py-2 text-xs font-semibold transition-all sm:text-sm ${
              mode === "quick_word"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <FileText className="h-4 w-4" aria-hidden />
            Quick Log (Word)
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Customer & Project section */}
        <Card>
          <CardHeader className="pb-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base">1. Customer &amp; Project</CardTitle>
                <CardDescription>Link this quotation to a new project or attach it to an existing one.</CardDescription>
              </div>
              <div className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setProjectMode("new")}
                  className={`rounded px-2.5 py-1 font-medium ${projectMode === "new" ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"}`}
                >
                  New Project
                </button>
                <button
                  type="button"
                  onClick={() => setProjectMode("existing")}
                  className={`rounded px-2.5 py-1 font-medium ${projectMode === "existing" ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"}`}
                >
                  Existing Project
                </button>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {loadingRefs ? (
              <div className="flex items-center text-sm text-slate-500">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />
                Loading customers and projects…
              </div>
            ) : projectMode === "existing" ? (
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="existing-project">Project</Label>
                  <select
                    id="existing-project"
                    value={existingProjectId}
                    onChange={(e) => setExistingProjectId(e.target.value)}
                    className="h-9 w-full rounded-lg border border-input bg-white px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    <option value="">Select an existing project…</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.project_code} — {p.title} ({p.customer?.name ?? "Customer"})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="rounded-xl border border-violet-200 bg-violet-50/40 p-3.5 space-y-3">
                  <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-slate-900">
                    <input
                      type="checkbox"
                      checked={isVariation}
                      onChange={(e) => setIsVariation(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 accent-[#7C5CFA]"
                    />
                    <span>Mark as Variation / Additional Work (billed as a separate Variation Invoice)</span>
                  </label>
                  {isVariation && (
                    <div className="space-y-1.5">
                      <Label htmlFor="variation-title" className="text-xs">
                        Variation Title / Summary
                      </Label>
                      <Input
                        id="variation-title"
                        value={variationTitle}
                        onChange={(e) => setVariationTitle(e.target.value)}
                        placeholder="e.g. Variation #1 — Extra Pantry Glass Partition & Shower Cubicle"
                        className="bg-white"
                      />
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="customer-select">Customer</Label>
                    <button
                      type="button"
                      onClick={() => setShowNewCustomer((v) => !v)}
                      className="inline-flex items-center text-xs font-medium text-sky-700 hover:underline"
                    >
                      <UserPlus className="mr-1 h-3.5 w-3.5" aria-hidden />
                      {showNewCustomer ? "Cancel new customer" : "+ Quick add customer"}
                    </button>
                  </div>
                  <select
                    id="customer-select"
                    value={customerId}
                    onChange={(e) => setCustomerId(e.target.value)}
                    className="h-9 w-full rounded-lg border border-input bg-white px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    <option value="">Select a customer…</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} {c.phone ? `(${c.phone})` : ""}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="project-title">Project Title</Label>
                  <Input
                    id="project-title"
                    value={projectTitle}
                    onChange={(e) => setProjectTitle(e.target.value)}
                    placeholder="e.g. Aluminium Curtain Wall — Colombo 03"
                  />
                </div>
              </div>
            )}

            {showNewCustomer && projectMode === "new" && (
              <div className="rounded-lg border border-sky-200 bg-sky-50/50 p-4">
                <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-sky-900">Quick Add Customer</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Input
                    placeholder="Customer / Company Name *"
                    value={newCustomer.name}
                    onChange={(e) => setNewCustomer((c) => ({ ...c, name: e.target.value }))}
                  />
                  <Input
                    placeholder="Phone (e.g. +94 77 123 4567)"
                    value={newCustomer.phone}
                    onChange={(e) => setNewCustomer((c) => ({ ...c, phone: e.target.value }))}
                  />
                  <Input
                    type="email"
                    placeholder="Email"
                    value={newCustomer.email}
                    onChange={(e) => setNewCustomer((c) => ({ ...c, email: e.target.value }))}
                  />
                  <Input
                    placeholder="Address"
                    value={newCustomer.address}
                    onChange={(e) => setNewCustomer((c) => ({ ...c, address: e.target.value }))}
                  />
                </div>
                <div className="mt-3 flex justify-end">
                  <Button type="button" size="sm" disabled={creatingCustomer} onClick={() => void handleCreateCustomer()}>
                    {creatingCustomer && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" aria-hidden />}
                    Save Customer
                  </Button>
                </div>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-2">
                <Label htmlFor="issue-date">Issue Date</Label>
                <Input id="issue-date" type="date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="valid-until">Valid Until</Label>
                <Input id="valid-until" type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="quote-status">Initial Status</Label>
                <select
                  id="quote-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as "draft" | "sent")}
                  className="h-9 w-full rounded-lg border border-input bg-white px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <option value="draft">Draft</option>
                  <option value="sent">Sent to Customer</option>
                </select>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Mode A: Quick Log (Word Quotation) */}
        {mode === "quick_word" ? (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">2. Quick Log (External Word Quotation)</CardTitle>
              <CardDescription>
                Prepared the BOQ in Microsoft Word? Enter the scope summary and lump-sum total to reserve an official{" "}
                <span className="font-mono">QT-YYYY-XXX</span> number immediately.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="scope-summary">Scope Summary</Label>
                <Textarea
                  id="scope-summary"
                  rows={4}
                  value={scopeSummary}
                  onChange={(e) => setScopeSummary(e.target.value)}
                  placeholder="Describe the aluminium fabrication & installation scope covered in the Word quotation…"
                />
              </div>

              <div className="max-w-sm space-y-2">
                <Label htmlFor="lump-sum">Lump-sum Total Amount (Rs.)</Label>
                <Input
                  id="lump-sum"
                  type="text"
                  inputMode="decimal"
                  value={lumpSumAmount}
                  onChange={(e) => setLumpSumAmount(e.target.value)}
                  placeholder="e.g. 2000000.00"
                  className="font-mono text-base"
                />
                {toCents(lumpSumAmount) !== null && (
                  <p className="text-xs font-medium text-slate-600">Preview: {formatLKR(lumpSumAmount)}</p>
                )}
              </div>
            </CardContent>
          </Card>
        ) : (
          /* Mode B: Detailed Builder */
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base">2. Itemized Quotation Builder</CardTitle>
                  <CardDescription>
                    Amounts calculate automatically using exact decimal math; the server verifies all line totals on save.
                  </CardDescription>
                </div>
                <Button type="button" size="sm" variant="outline" onClick={() => setItems((prev) => [...prev, makeRow()])}>
                  <Plus className="mr-1.5 h-4 w-4" aria-hidden />
                  Add Row
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[920px] border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[#231F20] bg-[#231F20] text-left text-xs font-semibold uppercase tracking-wide text-white">
                      <th className="w-11 px-2 py-2.5 text-center">No.</th>
                      <th className="w-20 px-2 py-2.5">Dwg.</th>
                      <th className="w-36 px-2 py-2.5">Area</th>
                      <th className="bg-[#F2C900] px-2.5 py-2.5 text-[#111111]">Description (multi-line)</th>
                      <th className="w-28 px-2 py-2.5">Type / Unit</th>
                      <th className="w-24 px-2 py-2.5 text-right">Qty / Sq.ft</th>
                      <th className="w-28 px-2 py-2.5 text-right">Price/Sq.ft</th>
                      <th className="w-36 px-2 py-2.5 text-right">Total Value (Rs.)</th>
                      <th className="w-10 px-2 py-2.5" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {items.map((row, idx) => (
                      <tr key={row.id} className="align-top">
                        <td className="px-2 py-2.5 text-center font-mono text-xs font-semibold text-slate-600">
                          {String(idx + 1).padStart(2, "0")}
                        </td>
                        <td className="px-1.5 py-2">
                          <Input
                            aria-label={`Row ${idx + 1} drawing number`}
                            value={row.dwg_no}
                            onChange={(e) => updateRow(row.id, "dwg_no", e.target.value)}
                            placeholder="-"
                            className="h-9 text-xs"
                          />
                        </td>
                        <td className="px-1.5 py-2">
                          <Textarea
                            aria-label={`Row ${idx + 1} area`}
                            rows={2}
                            value={row.area}
                            onChange={(e) => updateRow(row.id, "area", e.target.value)}
                            placeholder="e.g. GYPSUM WALL PARTITION"
                            className="min-h-[60px] text-xs"
                          />
                        </td>
                        <td className="px-1.5 py-2">
                          <Textarea
                            aria-label={`Row ${idx + 1} description`}
                            rows={3}
                            value={row.description}
                            onChange={(e) => updateRow(row.id, "description", e.target.value)}
                            placeholder={"SUPPLY AND INSTALLATION OF ...\nSIZE: ...\nBRAND: SWISSTEK\nCOLOUR: WHITE POWDERCOATED"}
                            className="min-h-[76px] text-xs leading-relaxed"
                          />
                        </td>
                        <td className="space-y-1.5 px-1.5 py-2">
                          <select
                            aria-label={`Row ${idx + 1} pricing mode`}
                            value={row.pricing_mode}
                            onChange={(e) => updateRow(row.id, "pricing_mode", e.target.value)}
                            className="h-8 w-full rounded-md border border-input bg-slate-50 px-1.5 text-[11px] font-medium"
                          >
                            <option value="rate">Sq.ft × Rate</option>
                            <option value="fixed">Unit / Fixed</option>
                          </select>
                          <Input
                            aria-label={`Row ${idx + 1} unit`}
                            list="prime-units"
                            value={row.unit}
                            onChange={(e) => updateRow(row.id, "unit", e.target.value)}
                            placeholder={row.pricing_mode === "fixed" ? "UNIT or -" : "Sq.ft"}
                            className="h-8 text-xs"
                          />
                        </td>
                        <td className="px-1.5 py-2">
                          <Input
                            aria-label={`Row ${idx + 1} quantity`}
                            type="text"
                            inputMode="decimal"
                            value={row.qty}
                            onChange={(e) => updateRow(row.id, "qty", e.target.value)}
                            placeholder={row.pricing_mode === "fixed" ? "1 or 0" : "185.00"}
                            className="h-9 text-right font-mono text-xs"
                          />
                        </td>
                        <td className="px-1.5 py-2">
                          {row.pricing_mode === "fixed" ? (
                            <div className="flex h-9 items-center justify-center rounded-md border border-dashed border-slate-200 bg-slate-50 font-mono text-xs text-slate-400">
                              —
                            </div>
                          ) : (
                            <Input
                              aria-label={`Row ${idx + 1} rate`}
                              type="text"
                              inputMode="decimal"
                              value={row.rate}
                              onChange={(e) => updateRow(row.id, "rate", e.target.value)}
                              placeholder="700.00"
                              className="h-9 text-right font-mono text-xs"
                            />
                          )}
                        </td>
                        <td className="px-1.5 py-2 text-right">
                          {row.pricing_mode === "fixed" ? (
                            <Input
                              aria-label={`Row ${idx + 1} fixed total value`}
                              type="text"
                              inputMode="decimal"
                              value={row.fixed_amount}
                              onChange={(e) => updateRow(row.id, "fixed_amount", e.target.value)}
                              placeholder="120000.00"
                              className="h-9 text-right font-mono text-xs font-semibold"
                            />
                          ) : (
                            <div className="py-2 font-mono text-xs font-semibold tabular-nums text-slate-900">
                              {formatLKR(rowAmounts[idx] ?? "0.00")}
                            </div>
                          )}
                        </td>
                        <td className="px-1 py-2 text-center">
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            aria-label={`Remove row ${idx + 1}`}
                            disabled={items.length === 1}
                            onClick={() => removeRow(row.id)}
                            className="h-8 w-8 text-slate-400 hover:text-red-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-slate-200 bg-slate-50">
                      <td colSpan={7} className="px-3 py-3 text-right text-xs font-semibold uppercase tracking-wide text-slate-600">
                        Total Amount (LKR)
                      </td>
                      <td className="px-2 py-3 text-right font-mono text-sm font-bold tabular-nums text-slate-900">
                        {formatLKR(detailedTotal)}
                      </td>
                      <td />
                    </tr>
                  </tfoot>
                </table>
                <datalist id="prime-units">
                  <option value="Sq.ft" />
                  <option value="UNIT" />
                  <option value="NOS" />
                  <option value="SET" />
                  <option value="LM" />
                  <option value="LOT" />
                  <option value="-" />
                </datalist>
              </div>
              <p className="text-[11px] text-slate-500">
                Tip: Use <strong>Sq.ft × Rate</strong> for area-based items (e.g. 185.00 × 700.00), or switch to{" "}
                <strong>Unit / Fixed</strong> for doors/lump-sum items (e.g. <code>1 UNIT</code> or <code>-</code> with direct Total Value).
              </p>
            </CardContent>
          </Card>
        )}

        {/* Terms & Milestones Preview */}
        <div className="grid gap-6 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">3. Additional Terms &amp; Notes</CardTitle>
              <CardDescription>
                Printed alongside Prime Aluminium&apos;s standard Terms &amp; Conditions on the A4 quotation sheet.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Textarea rows={3} value={terms} onChange={(e) => setTerms(e.target.value)} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <CardTitle className="text-base">Payment Schedule ({stages.length} stages)</CardTitle>
              <button
                type="button"
                onClick={() => setEditingStages((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#7C5CFA] hover:underline"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden />
                {editingStages ? "Done" : "Edit Stages"}
              </button>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              {editingStages ? (
                <MilestonesEditor stages={stages} onChange={setStages} previewTotal={previewTotal} />
              ) : (
                <>
                  {stages.map((stage, idx) => (
                    <div key={`${stage.label}-${idx}`} className="flex justify-between gap-2">
                      <span className="truncate text-slate-600">
                        {stage.label} ({stage.percentage}%)
                      </span>
                      <span className="shrink-0 font-mono font-medium tabular-nums">
                        {formatLKR(stageAmounts[idx] ?? "0.00")}
                      </span>
                    </div>
                  ))}
                  <div className="flex justify-between border-t pt-2 font-semibold text-slate-900">
                    <span>Total</span>
                    <span className="font-mono tabular-nums">{formatLKR(previewTotal)}</span>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="flex items-center justify-end gap-3">
          <Link href="/quotations">
            <Button type="button" variant="outline" disabled={submitting}>
              Cancel
            </Button>
          </Link>
          <Button type="submit" disabled={submitting}>
            {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />}
            {mode === "quick_word" ? "Generate Quote Number" : "Save Quotation"}
          </Button>
        </div>
      </form>
    </div>
  );
}

export default function NewQuotationPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center py-20 text-slate-500">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#7C5CFA]" aria-hidden />
          Loading quotation builder…
        </div>
      }
    >
      <NewQuotationInner />
    </Suspense>
  );
}
