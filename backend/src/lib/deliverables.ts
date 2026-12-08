export type DeliverableStatus = "NOT_STARTED" | "IN_PROGRESS" | "SUBMITTED" | "APPROVED" | "REJECTED";

export function completionRate(done: number, total: number): number {
  if (total <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((done / total) * 100)));
}

export function getDisplayStatus(status: DeliverableStatus, dueAt: Date | null, now = new Date()) {
  if (status !== "APPROVED" && dueAt && dueAt.getTime() < now.getTime()) return "OVERDUE";
  return status;
}
