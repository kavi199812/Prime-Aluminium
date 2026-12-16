export interface Customer {
  id: number;
  name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
}

export type ProjectStatus = "quoted" | "confirmed" | "in_progress" | "completed" | "cancelled";

export interface Project {
  id: number;
  project_code: string;
  title: string;
  scope_summary: string | null;
  status: ProjectStatus;
  total_value: string;
  start_date: string | null;
  end_date: string | null;
  customer?: Customer;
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
  amount: string;
  payment_date: string;
  payment_method: PaymentMethod;
  reference_no: string | null;
  status: "valid" | "void";
  void_reason: string | null;
  project?: Project;
  invoice?: Invoice;
}

export type ExpenseCategory = "material" | "labor" | "transport" | "other";

export interface Expense {
  id: number;
  project_id: number;
  category: ExpenseCategory;
  vendor_or_worker: string | null;
  description: string | null;
  bill_no: string | null;
  amount: string;
  expense_date: string;
  status: "valid" | "void";
  void_reason: string | null;
  project?: Project;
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
  collected_this_month: string;
  active_projects_count: number;
  overall_receivables: {
    total_pending: string;
    by_client: { customer_id: number; customer_name: string; invoice_count: number; pending: string }[];
    by_project: DashboardReceivableProject[];
  };
  total_revenue: string;
  total_expenses: string;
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
