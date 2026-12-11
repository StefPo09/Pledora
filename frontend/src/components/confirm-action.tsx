"use client";

import { useState } from "react";

/**
 * Two-step destructive action (no browser alert/confirm dialogs): the first click asks, the second performs it.
 * `label` should be specific for assistive tech, e.g. "Remove ana@example.com".
 */
export function ConfirmAction({
  label,
  visibleLabel,
  confirmLabel = "Yes, continue",
  onConfirm,
  disabled,
}: {
  label: string;
  visibleLabel: string;
  confirmLabel?: string;
  onConfirm: () => void | Promise<void>;
  disabled?: boolean;
}) {
  const [asking, setAsking] = useState(false);

  if (!asking) {
    return (
      <button
        type="button"
        aria-label={label}
        disabled={disabled}
        onClick={() => setAsking(true)}
        className="rounded-md px-2 py-1 text-sm text-danger transition hover:bg-danger/10 disabled:opacity-50"
      >
        {visibleLabel}
      </button>
    );
  }
  return (
    <span role="group" aria-label={`Confirm: ${label}`} className="inline-flex items-center gap-1">
      <span className="text-sm text-muted">Sure?</span>
      <button
        type="button"
        onClick={async () => {
          setAsking(false);
          await onConfirm();
        }}
        className="rounded-md bg-red-600 px-2 py-1 text-sm text-white hover:bg-red-700"
      >
        {confirmLabel}
      </button>
      <button type="button" onClick={() => setAsking(false)} className="rounded-md px-2 py-1 text-sm hover:bg-bg2">
        Cancel
      </button>
    </span>
  );
}
