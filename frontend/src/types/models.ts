export interface Customer {
  id: number;
  name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
}

export type ProjectStatus = "quoted" | "confirmed" | "in_progress" | "completed" | "cancelled";

export interface PaymentMilestoneStage {
  label: string;
  percentage: number;
  description?: string | null;
}

export interface Project {
  id: number;
  project_code: string;
  title: string;
  scope_summary: string | null;
  payment_milestones?: PaymentMilestoneStage[] | null;
  status: ProjectStatus;
  total_value: string;
  start_date: string | null;
  end_date: string | null;
  customer?: Customer;
  discount_amount?: string;
  net_value?: string;
  total_expenses?: string;
  paid_amount?: string;
  pending_receivable?: string;
  net_profit?: string;
}

export type QuotationStatus = "draft" | "sent" | "approved" | "rejected";

export interface QuotationItem {
  item_no: number;
  dwg_no: string | null;
  area: string | null;
  description: string;
  unit: string | null;
  qty: string;
  rate: string;
  amount: string;
}

export interface Quotation {
  id: number;
  project_id: number;
  quote_number: string;
  sequence_no: number;
  issue_date: string;
  valid_until: string | null;
  is_external_word: boolean;
  is_variation?: boolean;
  variation_title?: string | null;
  scope_summary?: string | null;
  total_amount: string;
  terms_conditions: string | null;
  status: QuotationStatus;
  items?: QuotationItem[];
  project?: Project;
  invoice?: Invoice | null;
}

export type InvoiceStatus = "unpaid" | "partial" | "paid" | "void";

export type MilestoneType = "advance_50" | "progress_30" | "final_20" | "custom";
export type PaymentMethod = "bank_transfer" | "cheque" | "cash";

export interface Payment {
  id: number;
  receipt_number: string;
  project_id: number;
  invoice_id: number | null;
  milestone_type: MilestoneType;
  milestone_label?: string | null;
  amount: string;
  payment_date: string;
  payment_method: PaymentMethod;
  reference_no: string | null;
  status: "valid" | "void";
  void_reason: string | null;
  project?: Project;
  invoice?: Invoice;
}

export type ExpenseCategory = "material" | "labor" | "transport" | "salary" | "utilities" | "rent" | "other";

export interface ExpenseAttachment {
  id: number;
  name: string;
  mime_type: string | null;
  size_bytes: number;
  created_at?: string | null;
}

export interface Expense {
  id: number;
  project_id: number | null;
  category: ExpenseCategory;
  vendor_or_worker: string | null;
  description: string | null;
  bill_no: string | null;
  has_attachment?: boolean;
  attachments_count?: number;
  attachments?: ExpenseAttachment[];
  attachment_name?: string | null;
  attachment_mime?: string | null;
  amount: string;
  expense_date: string;
  status: "valid" | "void";
  void_reason: string | null;
  project?: Project | null;
}

export interface ExpenseSummary {
  total_valid: string;
  salaries_this_month: string;
  salaries_total: string;
  project_costs: string;
  company_overhead: string;
}

export interface SalesData {
  currency: string;
  filter?: {
    from: string | null;
    to: string | null;
    granularity: "daily" | "monthly";
  };
  summary: {
    total_invoiced: string;
    total_collected: string;
    invoiced_this_month: string;
    collected_this_month: string;
    pending_receivables: string;
    valid_receipts_count: number;
    paid_invoices_count: number;
    open_invoices_count: number;
  };
  by_method: {
    method: PaymentMethod;
    count: number;
    total: string;
  }[];
  monthly_trend: {
    month: string;
    label: string;
    short: string;
    invoiced: string;
    collected: string;
    expenses: string;
  }[];
}

export interface DashboardReceivableProject {
  project_id: number;
  project_code: string;
  project_title: string;
  customer_id: number;
  customer_name: string;
  invoice_count: number;
  pending: string;
  last_payment_date: string | null;
}

export interface DashboardProjectProfitability {
  project_id: number;
  project_code: string;
  title: string;
  customer_name: string;
  status: ProjectStatus;
  budget: string;
  total_expenses: string;
  paid_amount: string;
  net_profit: string;
  margin_percent: string | null;
}

export interface DashboardData {
  currency: string;
  filter?: { from: string | null; to: string | null };
  total_sales: string;
  collected_this_month: string;
  active_projects_count: number;
  overall_receivables: {
    total_pending: string;
    by_client: { customer_id: number; customer_name: string; invoice_count: number; pending: string }[];
    by_project: DashboardReceivableProject[];
  };
  total_revenue: string;
  all_time_revenue?: string;
  total_expenses: string;
  expenses_breakdown?: {
    salaries: string;
    project_costs: string;
    company_overhead: string;
    by_category: { category: ExpenseCategory; count: number; total: string }[];
  };
  net_profit: string;
  project_profitability: DashboardProjectProfitability[];
}

export interface Invoice {
  id: number;
  project_id: number;
  quotation_id: number;
  invoice_number: string;
  sequence_no: number;
  issue_date: string;
  due_date: string | null;
  total_amount: string;
  discount_amount: string;
  discount_reason: string | null;
  net_amount: string;
  paid_amount: string;
  outstanding: string;
  status: InvoiceStatus;
  void_reason: string | null;
  project?: Project;
  quotation?: Quotation;
  payments?: Payment[];
}

export interface PaginatedResponse<T> {
  data: T[];
  meta?: {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
  };
}
