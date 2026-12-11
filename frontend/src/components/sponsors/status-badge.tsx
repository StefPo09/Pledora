import type { SponsorStatus } from "@/lib/api";
import { STATUS_LABEL } from "@/lib/sponsor-labels";

const STYLE: Record<SponsorStatus, string> = {
  PROSPECT: "border-line bg-bg2 text-muted",
  ACTIVE: "border-success/40 bg-success/10 text-success",
  PAUSED: "border-warning/40 bg-warning/10 text-warning",
  FORMER: "border-line bg-bg2 text-muted line-through decoration-muted/50",
};

export function StatusBadge({ status }: { status: SponsorStatus }) {
  return <span className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-medium ${STYLE[status]}`}>{STATUS_LABEL[status]}</span>;
}
