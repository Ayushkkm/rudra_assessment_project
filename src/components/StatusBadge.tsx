"use client";

import React from "react";

const STATUS_STYLES: Record<string, string> = {
  DRAFT: "bg-slate-100 text-slate-700 border-slate-200",
  PENDING_APPROVAL: "bg-amber-50 text-amber-800 border-amber-200",
  APPROVED: "bg-emerald-50 text-emerald-800 border-emerald-200",
  REJECTED: "bg-rose-50 text-rose-800 border-rose-200",
  QUEUED: "bg-sky-50 text-sky-800 border-sky-200",
  SCHEDULED: "bg-indigo-50 text-indigo-800 border-indigo-200",
  PROCESSING: "bg-violet-50 text-violet-800 border-violet-200 animate-pulse",
  PUBLISHED: "bg-green-100 text-green-800 border-green-300",
  FAILED: "bg-red-100 text-red-800 border-red-300",
  PASSED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  FLAGGED: "bg-orange-50 text-orange-800 border-orange-200",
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
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${style}`}
    >
      {label}
    </span>
  );
}
