export type ApplicationStatus = "pending" | "approved" | "rejected";

export function isApplicationStatus(value: string): value is ApplicationStatus {
  return value === "pending" || value === "approved" || value === "rejected";
}

export function parseApplicationStatus(value: unknown): ApplicationStatus {
  const status = String(value ?? "").trim();
  if (!isApplicationStatus(status)) throw new Error("申请状态无效");
  return status;
}

export function applicationStatusLabel(status: ApplicationStatus): string {
  if (status === "pending") return "待审";
  if (status === "approved") return "已通过";
  return "已拒绝";
}

export function probePassed(status: string): boolean {
  return status === "operational" || status === "degraded" || status === "validation_failed";
}
