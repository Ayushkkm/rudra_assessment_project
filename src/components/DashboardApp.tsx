"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Sparkles,
  CheckCircle2,
  XCircle,
  Send,
  CalendarClock,
  RefreshCw,
  AlertTriangle,
  LogOut,
  Edit3,
  History,
  Server,
  ShieldCheck,
  Clock,
  Layers,
  Trash2,
  Megaphone,
  Hash,
} from "lucide-react";
import { StatusBadge } from "./StatusBadge";

interface UserInfo {
  userId: string;
  email: string;
  name: string;
  role: string;
}

interface FlaggedClaim {
  claim: string;
  reason: string;
  severity: "high" | "medium";
  suggestion: string;
}

interface ValidationNotes {
  isValid: boolean;
  flaggedClaims: FlaggedClaim[];
  summary: string;
}

interface ApprovalLog {
  id: string;
  action: string;
  actorEmail: string;
  note: string | null;
  createdAt: string;
}

interface PublishJob {
  id: string;
  platform: "FACEBOOK" | "INSTAGRAM";
  idempotencyKey: string;
  bullmqJobId: string | null;
  status: string;
  attempts: number;
  maxAttempts: number;
  lastError: string | null;
  externalPostId: string | null;
  providerResponse: Record<string, unknown> | null;
  scheduledFor: string | null;
  startedAt: string | null;
  completedAt: string | null;
}

interface PostRecord {
  id: string;
  businessName: string;
  businessDetails: string;
  topic: string;
  targetAudience: string;
  tone: string;
  platforms: ("FACEBOOK" | "INSTAGRAM")[];
  caption: string;
  hashtags: string[];
  cta: string;
  validationStatus: "UNCHECKED" | "PASSED" | "FLAGGED";
  validationNotes: ValidationNotes | null;
  status: string;
  scheduledAt: string | null;
  approvedAt: string | null;
  approvedBy: string | null;
  rejectionReason: string | null;
  publishedAt: string | null;
  simulateFailure: boolean;
  createdAt: string;
  approvalLogs: ApprovalLog[];
  publishJobs: PublishJob[];
}

interface Metrics {
  totalPosts: number;
  scheduledPosts: number;
  publishedPosts: number;
  failedJobs: number;
}

const FILTER_TABS: Array<{ key: string; label: string }> = [
  { key: "ALL", label: "All Posts" },
  { key: "PENDING_APPROVAL", label: "Pending Approval" },
  { key: "APPROVED", label: "Approved" },
  { key: "SCHEDULED", label: "Scheduled" },
  { key: "QUEUED", label: "Queued" },
  { key: "PROCESSING", label: "Processing" },
  { key: "PUBLISHED", label: "Published" },
  { key: "FAILED", label: "Failed" },
  { key: "REJECTED", label: "Rejected" },
  { key: "DRAFT", label: "Drafts" },
];

function PlatformPill({ platform }: { platform: "FACEBOOK" | "INSTAGRAM" }) {
  if (platform === "INSTAGRAM") {
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-gradient-to-r from-fuchsia-50 to-pink-50 text-pink-700 border border-pink-200">
        Instagram
      </span>
    );
  }
  return (
    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
      Facebook
    </span>
  );
}

export function DashboardApp({
  user,
  onLogout,
}: {
  user: UserInfo;
  onLogout: () => void;
}) {
  const [metrics, setMetrics] = useState<Metrics>({
    totalPosts: 0,
    scheduledPosts: 0,
    publishedPosts: 0,
    failedJobs: 0,
  });
  const [posts, setPosts] = useState<PostRecord[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [loadingPosts, setLoadingPosts] = useState(true);
  const [toast, setToast] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // AI Studio State
  const [businessName, setBusinessName] = useState("CloudBrew Roasters");
  const [businessDetails, setBusinessDetails] = useState(
    "Specialty single-origin Arabica coffee roasted in small batches in Pune. Offers 250g and 500g bags with nationwide shipping in 2-4 days."
  );
  const [topic, setTopic] = useState("Monsoon Roast Espresso Blend Launch");
  const [targetAudience, setTargetAudience] = useState(
    "Home espresso enthusiasts and remote workers in India"
  );
  const [tone, setTone] = useState("Warm, crisp, and craft-focused");
  const [platforms, setPlatforms] = useState<("FACEBOOK" | "INSTAGRAM")[]>([
    "INSTAGRAM",
    "FACEBOOK",
  ]);
  const [feedback, setFeedback] = useState("");
  const [simulateFailure, setSimulateFailure] = useState(false);

  const [caption, setCaption] = useState("");
  const [hashtagsText, setHashtagsText] = useState("");
  const [cta, setCta] = useState("");
  const [validation, setValidation] = useState<ValidationNotes | null>(null);
  const [generating, setGenerating] = useState(false);
  const [savingPost, setSavingPost] = useState(false);

  // Per-post interactive states
  const [expandedPostId, setExpandedPostId] = useState<string | null>(null);
  const [rejectingPostId, setRejectingPostId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [editCaption, setEditCaption] = useState("");
  const [editHashtags, setEditHashtags] = useState("");
  const [editCta, setEditCta] = useState("");
  const [scheduleInputs, setScheduleInputs] = useState<Record<string, string>>({});
  const [busyPostId, setBusyPostId] = useState<string | null>(null);

  const showToast = useCallback((type: "ok" | "err", text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 5000);
  }, []);

  const fetchPosts = useCallback(async () => {
    try {
      const qs = statusFilter !== "ALL" ? `?status=${statusFilter}` : "";
      const res = await fetch(`/api/posts${qs}`);
      if (res.status === 401) {
        onLogout();
        return;
      }
      const data = await res.json();
      if (res.ok) {
        setMetrics(data.metrics);
        setPosts(data.posts);
      }
    } catch {
      // silent background poll failure
    } finally {
      setLoadingPosts(false);
    }
  }, [statusFilter, onLogout]);

  useEffect(() => {
    void fetchPosts();
  }, [fetchPosts]);

  // Auto-poll every 3.5s while any post is QUEUED, SCHEDULED, or PROCESSING
  useEffect(() => {
    const hasActiveJobs = posts.some((p) =>
      ["QUEUED", "SCHEDULED", "PROCESSING"].includes(p.status)
    );
    if (!hasActiveJobs) return;
    const timer = setInterval(() => {
      void fetchPosts();
    }, 3500);
    return () => clearInterval(timer);
  }, [posts, fetchPosts]);

  function togglePlatform(p: "FACEBOOK" | "INSTAGRAM") {
    setPlatforms((prev) =>
      prev.includes(p) ? (prev.length > 1 ? prev.filter((x) => x !== p) : prev) : [...prev, p]
    );
  }

  async function handleGenerate(isRegenerate = false) {
    setGenerating(true);
    try {
      const res = await fetch("/api/ai/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessName,
          businessDetails,
          topic,
          targetAudience,
          tone,
          platforms,
          feedback: isRegenerate ? feedback : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast("err", data.error || "AI generation failed");
        return;
      }
      setCaption(data.caption);
      setHashtagsText((data.hashtags as string[]).join(" "));
      setCta(data.cta);
      setValidation(data.validation);
      showToast(
        data.validation.isValid ? "ok" : "err",
        data.validation.isValid
          ? `Generated with ${data.modelUsed} — claims verified!`
          : "Generated, but claim validator flagged unsupported claim(s)."
      );
    } catch {
      showToast("err", "Network error during AI generation");
    } finally {
      setGenerating(false);
    }
  }

  async function handleSavePost(submitForApproval: boolean) {
    if (!caption.trim() || !cta.trim()) {
      showToast("err", "Generate or enter a caption and CTA first.");
      return;
    }
    setSavingPost(true);
    try {
      const hashtags = hashtagsText
        .split(/[\s,]+/)
        .map((t) => t.trim())
        .filter(Boolean);

      const res = await fetch("/api/posts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessName,
          businessDetails,
          topic,
          targetAudience,
          tone,
          platforms,
          caption,
          hashtags: hashtags.length ? hashtags : ["#SocialMedia"],
          cta,
          submitForApproval,
          simulateFailure,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast("err", data.error || "Failed to save post");
        return;
      }
      showToast(
        "ok",
        submitForApproval ? "Saved and submitted for approval!" : "Saved as draft."
      );
      setCaption("");
      setHashtagsText("");
      setCta("");
      setValidation(null);
      setFeedback("");
      void fetchPosts();
    } catch {
      showToast("err", "Network error saving post");
    } finally {
      setSavingPost(false);
    }
  }

  async function handleApprove(postId: string) {
    setBusyPostId(postId);
    try {
      const res = await fetch(`/api/posts/${postId}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ note: "Approved via Dashboard" }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast("err", data.error || "Approval failed");
        return;
      }
      showToast("ok", "Post approved! Ready for immediate or scheduled publishing.");
      void fetchPosts();
    } finally {
      setBusyPostId(null);
    }
  }

  async function handleReject(postId: string) {
    if (!rejectReason.trim()) {
      showToast("err", "Please provide a rejection reason.");
      return;
    }
    setBusyPostId(postId);
    try {
      const res = await fetch(`/api/posts/${postId}/reject`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: rejectReason }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast("err", data.error || "Rejection failed");
        return;
      }
      setRejectingPostId(null);
      setRejectReason("");
      showToast("ok", "Post rejected and logged in approval history.");
      void fetchPosts();
    } finally {
      setBusyPostId(null);
    }
  }

  async function handleSaveEdit(postId: string) {
    setBusyPostId(postId);
    try {
      const hashtags = editHashtags
        .split(/[\s,]+/)
        .map((t) => t.trim())
        .filter(Boolean);

      const res = await fetch(`/api/posts/${postId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          caption: editCaption,
          hashtags,
          cta: editCta,
          submitForApproval: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast("err", data.error || "Failed to update post");
        return;
      }
      setEditingPostId(null);
      showToast("ok", "Post updated, re-validated, and queued for approval.");
      void fetchPosts();
    } finally {
      setBusyPostId(null);
    }
  }

  async function handlePublish(postId: string, mode: "IMMEDIATE" | "SCHEDULED") {
    const rawSchedule = scheduleInputs[postId];
    if (mode === "SCHEDULED" && !rawSchedule) {
      showToast("err", "Pick a future date & time to schedule.");
      return;
    }
    setBusyPostId(postId);
    try {
      const res = await fetch(`/api/posts/${postId}/publish`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          scheduledAt:
            mode === "SCHEDULED" ? new Date(rawSchedule).toISOString() : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast("err", data.error || "Failed to enqueue publish job");
        return;
      }
      showToast(
        "ok",
        mode === "IMMEDIATE"
          ? "Queued for immediate publishing via BullMQ!"
          : "Scheduled in BullMQ!"
      );
      setExpandedPostId(postId);
      void fetchPosts();
    } finally {
      setBusyPostId(null);
    }
  }

  async function handleDelete(postId: string) {
    setBusyPostId(postId);
    try {
      const res = await fetch(`/api/posts/${postId}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json();
        showToast("err", data.error || "Failed to delete post");
        return;
      }
      showToast("ok", "Post deleted.");
      void fetchPosts();
    } finally {
      setBusyPostId(null);
    }
  }

  async function handleLogoutClick() {
    await fetch("/api/auth/logout", { method: "POST" });
    onLogout();
  }

  return (
    <div className="min-h-screen bg-slate-50/90 text-slate-900">
      {/* Top Navbar */}
      <header className="bg-slate-950 text-white border-b border-slate-800/80 sticky top-0 z-20 backdrop-blur">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center shadow-sm">
              <Sparkles className="w-4 h-4 text-white" />
            </div>
            <div>
              <h1 className="font-bold text-sm sm:text-base tracking-tight leading-tight">
                RUDRA SocialFlow AI
              </h1>
              <p className="text-[11px] text-slate-400 hidden sm:block">
                AI Content Studio • Claim Guard • BullMQ Publishing Automation
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={() => void fetchPosts()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800/90 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-200 transition cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs">
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
              <span className="font-medium text-slate-200">{user.name}</span>
            </div>
            <button
              onClick={() => void handleLogoutClick()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800/90 hover:bg-rose-950 hover:border-rose-800 border border-slate-700 text-xs font-medium text-slate-200 transition cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </header>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 max-w-sm">
          <div
            className={`px-4 py-3 rounded-xl shadow-xl border text-sm font-medium ${
              toast.type === "ok"
                ? "bg-emerald-950 text-emerald-50 border-emerald-700"
                : "bg-rose-950 text-rose-50 border-rose-700"
            }`}
          >
            {toast.text}
          </div>
        </div>
      )}

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-7 space-y-7">
        {/* KPI Dashboard Cards */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <KpiCard
            label="Total Posts"
            value={metrics.totalPosts}
            icon={<Layers className="w-5 h-5 text-indigo-600" />}
            accent="bg-indigo-50 border-indigo-100"
          />
          <KpiCard
            label="Scheduled Posts"
            value={metrics.scheduledPosts}
            icon={<Clock className="w-5 h-5 text-sky-600" />}
            accent="bg-sky-50 border-sky-100"
          />
          <KpiCard
            label="Published Posts"
            value={metrics.publishedPosts}
            icon={<CheckCircle2 className="w-5 h-5 text-emerald-600" />}
            accent="bg-emerald-50 border-emerald-100"
          />
          <KpiCard
            label="Failed Jobs"
            value={metrics.failedJobs}
            icon={<AlertTriangle className="w-5 h-5 text-rose-600" />}
            accent="bg-rose-50 border-rose-100"
          />
        </section>

        {/* Main 2-Column Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
          {/* Left Column: AI Content Generation Studio */}
          <section className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 bg-slate-50/60 flex items-center justify-between">
              <div>
                <h2 className="font-semibold text-base text-slate-900 flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-indigo-600" />
                  AI Content Studio
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Generate grounded posts with automatic claim verification
                </p>
              </div>
              <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-100">
                Gemini AI
              </span>
            </div>

            <div className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Business Name
                </label>
                <input
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm bg-slate-50/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 transition"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Verified Business Details
                  <span className="font-normal text-slate-400 ml-1">
                    (Used as ground truth to block unsupported claims)
                  </span>
                </label>
                <textarea
                  rows={3}
                  value={businessDetails}
                  onChange={(e) => setBusinessDetails(e.target.value)}
                  className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm leading-relaxed bg-slate-50/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 transition"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Content Topic
                </label>
                <input
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm bg-slate-50/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 transition"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Target Audience
                </label>
                <input
                  value={targetAudience}
                  onChange={(e) => setTargetAudience(e.target.value)}
                  className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm bg-slate-50/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 transition"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Preferred Tone
                  </label>
                  <input
                    value={tone}
                    onChange={(e) => setTone(e.target.value)}
                    className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm bg-slate-50/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 transition"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Target Platforms
                  </label>
                  <div className="flex gap-2">
                    {(["INSTAGRAM", "FACEBOOK"] as const).map((plat) => {
                      const active = platforms.includes(plat);
                      return (
                        <button
                          key={plat}
                          type="button"
                          onClick={() => togglePlatform(plat)}
                          className={`flex-1 py-2 px-3 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                            active
                              ? "bg-indigo-600 text-white border-indigo-600 shadow-sm"
                              : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                          }`}
                        >
                          {plat === "INSTAGRAM" ? "Instagram" : "Facebook"}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <button
                type="button"
                disabled={generating}
                onClick={() => void handleGenerate(false)}
                className="w-full py-2.5 px-4 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 disabled:opacity-60 text-white rounded-xl text-sm font-semibold flex items-center justify-center gap-2 shadow-sm transition cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                {generating ? "Generating & Verifying Claims..." : "Generate with Gemini AI"}
              </button>

              {/* Generated Content & Claim Validation Result */}
              {(caption || validation) && (
                <div className="pt-5 mt-2 border-t border-slate-200 space-y-4">
                  {validation && (
                    <div
                      className={`p-3.5 rounded-xl border text-xs space-y-2 ${
                        validation.isValid
                          ? "bg-emerald-50/80 border-emerald-200 text-emerald-900"
                          : "bg-amber-50/90 border-amber-200 text-amber-950"
                      }`}
                    >
                      <div className="font-semibold flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4 shrink-0" />
                        {validation.isValid
                          ? "Claim Verification Passed"
                          : "Unsupported Claims Flagged"}
                      </div>
                      <p className="leading-relaxed">{validation.summary}</p>
                      {validation.flaggedClaims.map((fc, idx) => (
                        <div
                          key={idx}
                          className="bg-white p-2.5 rounded-lg border border-amber-200/80 space-y-1"
                        >
                          <div>
                            <span className="font-semibold text-amber-900">Claim:</span>{" "}
                            &ldquo;{fc.claim}&rdquo;
                          </div>
                          <div className="text-slate-600">
                            <span className="font-semibold text-slate-800">Reason:</span>{" "}
                            {fc.reason}
                          </div>
                          <div className="text-emerald-700">
                            <span className="font-semibold">Suggestion:</span> {fc.suggestion}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Generated Caption (Editable)
                    </label>
                    <textarea
                      rows={4}
                      value={caption}
                      onChange={(e) => setCaption(e.target.value)}
                      className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Hashtags
                    </label>
                    <input
                      value={hashtagsText}
                      onChange={(e) => setHashtagsText(e.target.value)}
                      className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm text-indigo-700 font-medium"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Call To Action (CTA)
                    </label>
                    <input
                      value={cta}
                      onChange={(e) => setCta(e.target.value)}
                      className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm"
                    />
                  </div>

                  <div className="flex gap-2">
                    <input
                      value={feedback}
                      onChange={(e) => setFeedback(e.target.value)}
                      placeholder="Revision note (e.g. shorter, remove unverified claims)"
                      className="flex-1 px-3 py-2 border border-slate-200 rounded-xl text-xs"
                    />
                    <button
                      type="button"
                      disabled={generating}
                      onClick={() => void handleGenerate(true)}
                      className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-semibold cursor-pointer transition"
                    >
                      Regenerate
                    </button>
                  </div>

                  <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={simulateFailure}
                      onChange={(e) => setSimulateFailure(e.target.checked)}
                      className="rounded border-slate-300 text-indigo-600"
                    />
                    Simulate transient 503 error (tests BullMQ auto-retries)
                  </label>

                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <button
                      type="button"
                      disabled={savingPost}
                      onClick={() => void handleSavePost(false)}
                      className="py-2.5 px-3 border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-semibold cursor-pointer transition"
                    >
                      Save as Draft
                    </button>
                    <button
                      type="button"
                      disabled={savingPost}
                      onClick={() => void handleSavePost(true)}
                      className="py-2.5 px-3 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold cursor-pointer transition"
                    >
                      {savingPost ? "Saving..." : "Submit for Approval"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* Right Column: Approval Queue, Publishing & Job Details */}
          <section className="lg:col-span-7 space-y-5">
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-5 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-semibold text-base text-slate-900">
                    Publishing Workflow &amp; Post History
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Review claims, approve content, and schedule or publish via BullMQ
                  </p>
                </div>
                <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-slate-100 text-slate-600">
                  {posts.length} {posts.length === 1 ? "post" : "posts"}
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5 pt-1">
                {FILTER_TABS.map((tab) => (
                  <button
                    key={tab.key}
                    onClick={() => setStatusFilter(tab.key)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                      statusFilter === tab.key
                        ? "bg-slate-900 text-white shadow-sm"
                        : "bg-slate-100/80 text-slate-600 hover:bg-slate-200/70"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {loadingPosts ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
                Loading posts and job queues...
              </div>
            ) : posts.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
                No posts match this filter yet. Generate one in the AI Content Studio!
              </div>
            ) : (
              <div className="space-y-4">
                {posts.map((post) => {
                  const isApproved = post.status === "APPROVED";
                  const isFailed = post.status === "FAILED";
                  const canEdit = !["PUBLISHED", "PROCESSING", "QUEUED"].includes(post.status);
                  const isExpanded = expandedPostId === post.id;

                  return (
                    <article
                      key={post.id}
                      className="bg-white rounded-2xl border border-slate-200/90 shadow-sm hover:shadow-md transition-shadow p-6 space-y-4"
                    >
                      {/* Card Header */}
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <h3 className="font-bold text-base text-slate-900">
                              {post.businessName}
                            </h3>
                            {post.simulateFailure && (
                              <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-semibold">
                                Retry Demo
                              </span>
                            )}
                          </div>
                          <p className="text-xs font-medium text-slate-500">{post.topic}</p>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {post.platforms.map((p) => (
                            <PlatformPill key={p} platform={p} />
                          ))}
                          <StatusBadge status={post.status} />
                          <StatusBadge status={post.validationStatus} />
                        </div>
                      </div>

                      {/* Post Content Body */}
                      {editingPostId === post.id ? (
                        <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
                          <textarea
                            rows={3}
                            value={editCaption}
                            onChange={(e) => setEditCaption(e.target.value)}
                            className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm bg-white"
                          />
                          <input
                            value={editHashtags}
                            onChange={(e) => setEditHashtags(e.target.value)}
                            className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs bg-white"
                          />
                          <input
                            value={editCta}
                            onChange={(e) => setEditCta(e.target.value)}
                            className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs bg-white"
                          />
                          <div className="flex justify-end gap-2">
                            <button
                              onClick={() => setEditingPostId(null)}
                              className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-200 rounded-lg cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              disabled={busyPostId === post.id}
                              onClick={() => void handleSaveEdit(post.id)}
                              className="px-3.5 py-1.5 text-xs bg-slate-900 text-white rounded-lg font-semibold cursor-pointer"
                            >
                              Save &amp; Re-validate
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                            {post.caption}
                          </p>

                          {/* Hashtag Chips */}
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Hash className="w-3.5 h-3.5 text-slate-400 mr-0.5" />
                            {post.hashtags.map((tag, i) => (
                              <span
                                key={i}
                                className="px-2 py-0.5 rounded-md bg-indigo-50/80 text-indigo-700 text-xs font-medium"
                              >
                                {tag}
                              </span>
                            ))}
                          </div>

                          {/* Highlighted CTA Box */}
                          <div className="flex items-start gap-2 px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200/80 text-xs text-slate-700">
                            <Megaphone className="w-3.5 h-3.5 text-indigo-600 mt-0.5 shrink-0" />
                            <div>
                              <span className="font-semibold text-slate-900">CTA: </span>
                              {post.cta}
                            </div>
                          </div>
                        </div>
                      )}

                      {post.rejectionReason && (
                        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
                          <span className="font-semibold">Rejection Reason:</span>{" "}
                          {post.rejectionReason}
                        </div>
                      )}

                      {post.validationStatus === "FLAGGED" && post.validationNotes && (
                        <div className="p-3.5 rounded-xl bg-amber-50/90 border border-amber-200 text-xs text-amber-950 space-y-2">
                          <div className="font-semibold flex items-center gap-1.5">
                            <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                            {post.validationNotes.summary}
                          </div>
                          {post.validationNotes.flaggedClaims?.length > 0 && (
                            <ul className="space-y-1 pl-4 list-disc text-amber-900">
                              {post.validationNotes.flaggedClaims.map((fc, idx) => (
                                <li key={idx}>
                                  <span className="font-semibold">&ldquo;{fc.claim}&rdquo;</span> —{" "}
                                  {fc.reason}
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      )}

                      {/* Reject Reason Input */}
                      {rejectingPostId === post.id && (
                        <div className="flex gap-2 bg-rose-50 p-3 rounded-xl border border-rose-200">
                          <input
                            value={rejectReason}
                            onChange={(e) => setRejectReason(e.target.value)}
                            placeholder="Enter rejection reason..."
                            className="flex-1 px-3 py-1.5 border border-rose-300 rounded-lg text-xs bg-white"
                          />
                          <button
                            onClick={() => void handleReject(post.id)}
                            disabled={busyPostId === post.id}
                            className="px-3 py-1.5 bg-rose-700 text-white rounded-lg text-xs font-semibold cursor-pointer"
                          >
                            Confirm Reject
                          </button>
                          <button
                            onClick={() => setRejectingPostId(null)}
                            className="px-2.5 py-1.5 text-xs text-slate-600 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      )}

                      {/* Action Toolbar */}
                      <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                          {["DRAFT", "PENDING_APPROVAL", "REJECTED"].includes(post.status) && (
                            <button
                              disabled={busyPostId === post.id}
                              onClick={() => void handleApprove(post.id)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-sm cursor-pointer transition"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Approve
                            </button>
                          )}

                          {["DRAFT", "PENDING_APPROVAL", "APPROVED"].includes(post.status) && (
                            <button
                              disabled={busyPostId === post.id}
                              onClick={() => {
                                setRejectingPostId(post.id);
                                setRejectReason("");
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-semibold cursor-pointer transition"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              Reject
                            </button>
                          )}

                          {canEdit && (
                            <button
                              onClick={() => {
                                setEditingPostId(post.id);
                                setEditCaption(post.caption);
                                setEditHashtags(post.hashtags.join(" "));
                                setEditCta(post.cta);
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer transition"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              Edit
                            </button>
                          )}

                          {canEdit && (
                            <button
                              onClick={() => void handleDelete(post.id)}
                              disabled={busyPostId === post.id}
                              className="inline-flex items-center p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 text-xs cursor-pointer transition"
                              title="Delete post"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>

                        {/* Publishing Controls (Gated on Explicit Approval) */}
                        <div className="flex flex-wrap items-center gap-2">
                          {(isApproved || isFailed) && (
                            <>
                              <button
                                disabled={busyPostId === post.id}
                                onClick={() => void handlePublish(post.id, "IMMEDIATE")}
                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-sm cursor-pointer transition"
                              >
                                <Send className="w-3.5 h-3.5" />
                                {isFailed ? "Retry Publish" : "Publish Now"}
                              </button>
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="datetime-local"
                                  value={scheduleInputs[post.id] || ""}
                                  onChange={(e) =>
                                    setScheduleInputs((prev) => ({
                                      ...prev,
                                      [post.id]: e.target.value,
                                    }))
                                  }
                                  className="px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs bg-slate-50"
                                />
                                <button
                                  disabled={busyPostId === post.id}
                                  onClick={() => void handlePublish(post.id, "SCHEDULED")}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold cursor-pointer transition"
                                >
                                  <CalendarClock className="w-3.5 h-3.5" />
                                  Schedule
                                </button>
                              </div>
                            </>
                          )}

                          <button
                            onClick={() => setExpandedPostId(isExpanded ? null : post.id)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold cursor-pointer transition"
                          >
                            <History className="w-3.5 h-3.5" />
                            {isExpanded ? "Hide Details" : "Jobs & History"}
                          </button>
                        </div>
                      </div>

                      <div className="text-[11px] text-slate-400 flex items-center justify-between">
                        <span>Created {new Date(post.createdAt).toLocaleString()}</span>
                        {post.approvedBy && (
                          <span className="text-emerald-700 font-medium">
                            Approved by {post.approvedBy}
                          </span>
                        )}
                      </div>

                      {/* Expanded Jobs & Approval History */}
                      {isExpanded && (
                        <div className="pt-4 border-t border-slate-200 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                          <div className="space-y-2">
                            <div className="font-semibold text-slate-800 flex items-center gap-1.5">
                              <Server className="w-3.5 h-3.5 text-indigo-600" />
                              BullMQ Publish Jobs (Idempotent)
                            </div>
                            {post.publishJobs.length === 0 ? (
                              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-slate-500">
                                No publish jobs enqueued yet (requires explicit approval).
                              </div>
                            ) : (
                              post.publishJobs.map((job) => (
                                <div
                                  key={job.id}
                                  className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5"
                                >
                                  <div className="flex items-center justify-between">
                                    <PlatformPill platform={job.platform} />
                                    <StatusBadge status={job.status} />
                                  </div>
                                  <div className="text-slate-600">
                                    Attempts: <span className="font-semibold">{job.attempts}</span>/
                                    {job.maxAttempts}
                                  </div>
                                  <div className="text-slate-500 font-mono text-[10px] break-all">
                                    Key: {job.idempotencyKey}
                                  </div>
                                  {job.scheduledFor && (
                                    <div className="text-indigo-700 font-medium">
                                      Scheduled: {new Date(job.scheduledFor).toLocaleString()}
                                    </div>
                                  )}
                                  {job.externalPostId && (
                                    <div className="text-emerald-700 font-semibold">
                                      Mock Meta ID: {job.externalPostId}
                                    </div>
                                  )}
                                  {job.lastError && (
                                    <div className="text-rose-700 break-words">
                                      Last Error: {job.lastError}
                                    </div>
                                  )}
                                </div>
                              ))
                            )}
                          </div>

                          <div className="space-y-2">
                            <div className="font-semibold text-slate-800 flex items-center gap-1.5">
                              <History className="w-3.5 h-3.5 text-indigo-600" />
                              Approval &amp; Audit History
                            </div>
                            <div className="space-y-2">
                              {post.approvalLogs.map((log) => (
                                <div
                                  key={log.id}
                                  className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1"
                                >
                                  <div className="flex items-center justify-between">
                                    <span className="font-semibold text-slate-800">
                                      {log.action}
                                    </span>
                                    <span className="text-[10px] text-slate-400">
                                      {new Date(log.createdAt).toLocaleString()}
                                    </span>
                                  </div>
                                  {log.note && (
                                    <div className="text-slate-600 leading-relaxed">{log.note}</div>
                                  )}
                                  <div className="text-[10px] text-slate-400">
                                    by {log.actorEmail}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}

function KpiCard({
  label,
  value,
  icon,
  accent,
}: {
  label: string;
  value: number;
  icon: React.ReactNode;
  accent: string;
}) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-5 flex items-center justify-between">
      <div>
        <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
          {label}
        </div>
        <div className="text-3xl font-bold text-slate-900 mt-1.5 tracking-tight">{value}</div>
      </div>
      <div className={`p-3.5 rounded-2xl border ${accent}`}>{icon}</div>
    </div>
  );
}
