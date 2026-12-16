export type Role = "owner" | "accountant" | "estimator";

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: Role;
}

/** Cosmetic only — the Laravel API policies are the source of truth. */
export const canViewFinancials = (role: Role) => role !== "estimator";
