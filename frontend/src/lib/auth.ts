export type Role = "owner" | "accountant" | "estimator";

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: Role;
  has_pin?: boolean;
  permissions: { view_financials: boolean; view_dashboard: boolean };
}

export const ROLE_LABEL: Record<Role, string> = {
  owner: "Owner",
  accountant: "Accountant",
  estimator: "Estimator",
};

/** Cosmetic only — the Laravel API policies are the source of truth. */
export const canViewFinancials = (role: Role) => role !== "estimator";
