"use client";

import React from "react";

const STATUS_STYLES: Record<string, string> = {
  DRAFT: "bg-slate-100 text-slate-700 border-slate-200",
  PENDING_APPROVAL: "bg-amber-50 text-amber-700 border-amber-200/80",
  APPROVED: "bg-emerald-50 text-emerald-700 border-emerald-200/80",
  REJECTED: "bg-rose-50 text-rose-700 border-rose-200/80",
  QUEUED: "bg-sky-50 text-sky-700 border-sky-200/80",
  SCHEDULED: "bg-violet-50 text-violet-700 border-violet-200/80",
  PROCESSING: "bg-indigo-50 text-indigo-700 border-indigo-200/80 animate-pulse",
  PUBLISHED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  FAILED: "bg-red-50 text-red-700 border-red-200",
  PASSED: "bg-emerald-50 text-emerald-700 border-emerald-200/80",
  FLAGGED: "bg-amber-50 text-amber-800 border-amber-200",
  UNCHECKED: "bg-slate-100 text-slate-600 border-slate-200",
};

const LABELS: Record<string, string> = {
  DRAFT: "Draft",
  PENDING_APPROVAL: "Pending Approval",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  QUEUED: "Queued",
  SCHEDULED: "Scheduled",
  PROCESSING: "Processing",
  PUBLISHED: "Published",
  FAILED: "Failed",
  PASSED: "Claims Verified",
  FLAGGED: "Claims Flagged",
  UNCHECKED: "Unchecked",
};

export function StatusBadge({ status }: { status: string }) {
  const style = STATUS_STYLES[status] || "bg-slate-100 text-slate-700 border-slate-200";
  const label = LABELS[status] || status;
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border whitespace-nowrap ${style}`}
    >
      <span className="w-1.5 h-1.5 rounded-full bg-current opacity-80" />
      {label}
    </span>
  );
}
