"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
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
  LayoutDashboard,
  PenSquare,
  CheckSquare,
  Menu,
  X,
  Building2,
  Users,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Rocket,
  FileText,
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
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-gradient-to-r from-fuchsia-50 to-pink-50 text-pink-700 border border-pink-200/80">
        Instagram
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200/80">
      Facebook
    </span>
  );
}

function getInitials(name: string): string {
  const parts = name
    .replace(/[^a-zA-Z0-9\s]/g, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return (parts[0] || "US").slice(0, 2).toUpperCase();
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
  const [activeNav, setActiveNav] = useState<string>("DASHBOARD");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loadingPosts, setLoadingPosts] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [toast, setToast] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const studioRef = useRef<HTMLElement | null>(null);
  const workflowRef = useRef<HTMLElement | null>(null);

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
  const [expandedClaimsId, setExpandedClaimsId] = useState<string | null>(null);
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

  const fetchPosts = useCallback(
    async (manual = false) => {
      if (manual) setRefreshing(true);
      try {
        const qs = statusFilter !== "ALL" ? `?status=${statusFilter}` : "";
        const res = await fetch(`/api/posts${qs}`, { cache: "no-store" });
        if (res.status === 401) {
          onLogout();
          return;
        }
        const data = await res.json();
        if (res.ok) {
          setMetrics(data.metrics);
          setPosts(data.posts);
        } else if (manual) {
          showToast("err", data.error || "Failed to load posts");
        }
      } catch {
        if (manual) showToast("err", "Network error loading posts");
      } finally {
        setLoadingPosts(false);
        if (manual) setRefreshing(false);
      }
    },
    [statusFilter, onLogout, showToast]
  );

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

  function handleNavClick(navKey: string, filterKey?: string, scrollTo?: "studio" | "workflow") {
    setActiveNav(navKey);
    if (filterKey) setStatusFilter(filterKey);
    setMobileMenuOpen(false);
    if (scrollTo === "studio") {
      studioRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    } else if (scrollTo === "workflow") {
      workflowRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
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
      if (data.post) {
        setPosts((prev) => [data.post, ...prev]);
        setMetrics((m) => ({ ...m, totalPosts: m.totalPosts + 1 }));
      }
      setStatusFilter("ALL");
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
      if (data.post) {
        setPosts((prev) => prev.map((p) => (p.id === postId ? data.post : p)));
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
      if (data.post) {
        setPosts((prev) => prev.map((p) => (p.id === postId ? data.post : p)));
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
      if (data.post) {
        setPosts((prev) => prev.map((p) => (p.id === postId ? data.post : p)));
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
      if (data.post) {
        setPosts((prev) => prev.map((p) => (p.id === postId ? data.post : p)));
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

  const firstName = user.name.split(" ")[0] || "Reviewer";
  const hasActiveQueue = posts.some((p) =>
    ["QUEUED", "SCHEDULED", "PROCESSING"].includes(p.status)
  );

  const navItems = [
    {
      key: "DASHBOARD",
      label: "Dashboard",
      icon: LayoutDashboard,
      onClick: () => handleNavClick("DASHBOARD", "ALL"),
    },
    {
      key: "STUDIO",
      label: "Create Post",
      icon: PenSquare,
      onClick: () => handleNavClick("STUDIO", undefined, "studio"),
    },
    {
      key: "APPROVAL",
      label: "Approval Queue",
      icon: CheckSquare,
      onClick: () => handleNavClick("APPROVAL", "PENDING_APPROVAL", "workflow"),
    },
    {
      key: "SCHEDULED",
      label: "Scheduled Posts",
      icon: Clock,
      badge: metrics.scheduledPosts > 0 ? metrics.scheduledPosts : undefined,
      onClick: () => handleNavClick("SCHEDULED", "SCHEDULED", "workflow"),
    },
    {
      key: "PUBLISHED",
      label: "Published Posts",
      icon: Rocket,
      onClick: () => handleNavClick("PUBLISHED", "PUBLISHED", "workflow"),
    },
    {
      key: "HISTORY",
      label: "Post History",
      icon: History,
      onClick: () => handleNavClick("HISTORY", "ALL", "workflow"),
    },
  ];

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#15152F] text-white">
      {/* Brand */}
      <div className="px-6 py-6 flex items-center justify-between border-b border-white/10">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#6338F5] to-[#8B5CF6] flex items-center justify-center shadow-lg shadow-[#6338F5]/30">
            <Sparkles className="w-5 h-5 text-white" />
          </div>
          <div>
            <div className="font-bold text-base tracking-tight leading-none">RUDRA</div>
            <div className="text-[11px] text-indigo-200/75 mt-1 font-medium">
              SocialFlow AI
            </div>
          </div>
        </div>
        <button
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-4 py-6 space-y-1.5 overflow-y-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeNav === item.key;
          return (
            <button
              key={item.key}
              onClick={item.onClick}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition cursor-pointer ${
                active
                  ? "bg-gradient-to-r from-[#6338F5] to-[#4721C7] text-white shadow-md shadow-[#6338F5]/25"
                  : "text-slate-300 hover:text-white hover:bg-white/5"
              }`}
            >
              <span className="flex items-center gap-3">
                <Icon className="w-4 h-4 shrink-0" />
                {item.label}
              </span>
              {item.badge !== undefined && (
                <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-white/15 text-white">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Bottom User & Sign Out */}
      <div className="p-4 border-t border-white/10 space-y-3">
        <div className="flex items-center gap-3 px-2 py-1.5">
          <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#6338F5] to-violet-500 flex items-center justify-center text-xs font-bold text-white shrink-0">
            {getInitials(user.name)}
          </div>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-white truncate">{user.name}</div>
            <div className="text-[11px] text-slate-400 truncate">{user.email}</div>
          </div>
        </div>
        <button
          onClick={() => void handleLogoutClick()}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-white/5 hover:bg-rose-500/20 text-slate-300 hover:text-rose-200 border border-white/10 text-xs font-semibold transition cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F7F7FF] text-[#171735] flex">
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:block lg:w-64 lg:fixed lg:inset-y-0 lg:left-0 z-30">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] h-full z-10">{sidebarContent}</div>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 max-w-sm">
          <div
            className={`px-4 py-3 rounded-2xl shadow-xl border text-sm font-medium ${
              toast.type === "ok"
                ? "bg-[#15152F] text-emerald-200 border-emerald-500/40"
                : "bg-rose-950 text-rose-100 border-rose-500/40"
            }`}
          >
            {toast.text}
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 min-w-0">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
          {/* Welcome Header */}
          <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-start gap-3">
              <button
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden p-2 rounded-xl bg-white border border-[#E8E8F5] text-[#171735] shadow-xs"
                aria-label="Open menu"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div>
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#171735]">
                  Welcome back, {firstName}!
                </h1>
                <p className="text-xs sm:text-sm text-[#73738F] mt-0.5">
                  AI content generation, claim verification, approval workflow &amp; BullMQ
                  publishing.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white border border-[#E8E8F5] text-xs font-medium text-[#171735] shadow-2xs">
                <span
                  className={`w-2 h-2 rounded-full ${
                    hasActiveQueue ? "bg-indigo-500 animate-ping" : "bg-emerald-500"
                  }`}
                />
                {hasActiveQueue ? "BullMQ Processing" : "All Systems Online"}
              </div>

              <button
                onClick={() => void fetchPosts(true)}
                disabled={refreshing}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 border border-[#E8E8F5] text-xs font-semibold text-[#171735] shadow-2xs transition cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
                Refresh
              </button>

              <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full bg-gradient-to-r from-[#6338F5] to-[#4721C7] text-white text-xs font-bold shadow-sm">
                {getInitials(user.name)}
              </div>
            </div>
          </header>

          {/* KPI Dashboard Cards */}
          <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <KpiCard
              label="Total Posts"
              value={metrics.totalPosts}
              subtext="Created in workspace"
              icon={<FileText className="w-5 h-5 text-[#6338F5]" />}
              iconBg="bg-violet-50 border-violet-100"
            />
            <KpiCard
              label="Scheduled Posts"
              value={metrics.scheduledPosts}
              subtext="Waiting for publish time"
              icon={<Clock className="w-5 h-5 text-sky-600" />}
              iconBg="bg-sky-50 border-sky-100"
            />
            <KpiCard
              label="Published Posts"
              value={metrics.publishedPosts}
              subtext="Delivered via MockMetaGraphAPI"
              icon={<Rocket className="w-5 h-5 text-emerald-600" />}
              iconBg="bg-emerald-50 border-emerald-100"
            />
            <KpiCard
              label="Failed Jobs"
              value={metrics.failedJobs}
              subtext={metrics.failedJobs === 0 ? "All jobs healthy" : "Retry available"}
              icon={<AlertTriangle className="w-5 h-5 text-rose-600" />}
              iconBg="bg-rose-50 border-rose-100"
            />
          </section>

          {/* Main 2-Column Workspace */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            {/* Left Column: AI Content Studio */}
            <section
              ref={studioRef}
              className="xl:col-span-5 bg-white rounded-[20px] border border-[#E8E8F5] shadow-sm overflow-hidden"
            >
              {/* Purple Gradient Header */}
              <div className="px-6 py-5 bg-gradient-to-r from-[#6338F5] to-[#4721C7] text-white flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-xl bg-white/15 backdrop-blur-xs">
                    <Sparkles className="w-5 h-5 text-white" />
                  </div>
                  <div>
                    <h2 className="font-bold text-base tracking-tight">AI Content Studio</h2>
                    <p className="text-xs text-indigo-100/90 mt-0.5">
                      Generate grounded posts with automatic claim verification
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/15 border border-white/20 text-[11px] font-semibold whitespace-nowrap">
                  <Sparkles className="w-3 h-3" />
                  Gemini AI
                </span>
              </div>

              <div className="p-6 space-y-4">
                <div>
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-[#171735] mb-1.5">
                    <Building2 className="w-3.5 h-3.5 text-[#6338F5]" />
                    Business Name
                  </label>
                  <input
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    className="w-full px-3.5 py-2.5 border border-[#E8E8F5] rounded-xl text-sm bg-[#F7F7FF]/60 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#6338F5]/25 focus:border-[#6338F5] transition"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="flex items-center gap-1.5 text-xs font-semibold text-[#171735]">
                      <ShieldCheck className="w-3.5 h-3.5 text-[#6338F5]" />
                      Verified Business Details
                    </label>
                    <span className="text-[11px] text-[#73738F]">
                      {businessDetails.length}/3000
                    </span>
                  </div>
                  <textarea
                    rows={3}
                    value={businessDetails}
                    onChange={(e) => setBusinessDetails(e.target.value)}
                    className="w-full px-3.5 py-2.5 border border-[#E8E8F5] rounded-xl text-sm leading-relaxed bg-[#F7F7FF]/60 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#6338F5]/25 focus:border-[#6338F5] transition"
                  />
                  <p className="text-[11px] text-[#73738F] mt-1">
                    Used as ground truth by Claim Guard to flag unsupported promises.
                  </p>
                </div>

                <div>
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-[#171735] mb-1.5">
                    <Edit3 className="w-3.5 h-3.5 text-[#6338F5]" />
                    Content Topic
                  </label>
                  <input
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    className="w-full px-3.5 py-2.5 border border-[#E8E8F5] rounded-xl text-sm bg-[#F7F7FF]/60 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#6338F5]/25 focus:border-[#6338F5] transition"
                  />
                </div>

                <div>
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-[#171735] mb-1.5">
                    <Users className="w-3.5 h-3.5 text-[#6338F5]" />
                    Target Audience
                  </label>
                  <input
                    value={targetAudience}
                    onChange={(e) => setTargetAudience(e.target.value)}
                    className="w-full px-3.5 py-2.5 border border-[#E8E8F5] rounded-xl text-sm bg-[#F7F7FF]/60 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#6338F5]/25 focus:border-[#6338F5] transition"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#171735] mb-1.5">
                      Preferred Tone
                    </label>
                    <input
                      value={tone}
                      onChange={(e) => setTone(e.target.value)}
                      className="w-full px-3.5 py-2.5 border border-[#E8E8F5] rounded-xl text-sm bg-[#F7F7FF]/60 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#6338F5]/25 focus:border-[#6338F5] transition"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#171735] mb-1.5">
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
                            className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                              active
                                ? "bg-violet-50 text-[#6338F5] border-[#6338F5] shadow-2xs"
                                : "bg-white text-[#73738F] border-[#E8E8F5] hover:bg-slate-50"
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
                  className="w-full py-3 px-4 bg-gradient-to-r from-[#6338F5] to-[#4721C7] hover:opacity-95 disabled:opacity-60 text-white rounded-xl text-sm font-semibold flex items-center justify-center gap-2 shadow-md shadow-[#6338F5]/25 transition cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" />
                  {generating ? "Generating & Verifying Claims..." : "Generate with Gemini AI"}
                  {!generating && <ArrowRight className="w-4 h-4" />}
                </button>

                {/* Generated Content & Claim Validation Result */}
                {(caption || validation) && (
                  <div className="pt-5 mt-2 border-t border-[#E8E8F5] space-y-4">
                    {validation && (
                      <div
                        className={`p-4 rounded-2xl border text-xs space-y-2 ${
                          validation.isValid
                            ? "bg-emerald-50/80 border-emerald-200 text-emerald-900"
                            : "bg-amber-50/90 border-amber-200 text-amber-950"
                        }`}
                      >
                        <div className="font-semibold flex items-center gap-1.5">
                          <ShieldCheck className="w-4 h-4 shrink-0" />
                          {validation.isValid
                            ? "Claim Verification Passed"
                            : `Flagged ${validation.flaggedClaims.length} Unsupported Claim(s)`}
                        </div>
                        <p className="leading-relaxed">{validation.summary}</p>
                        {validation.flaggedClaims.map((fc, idx) => (
                          <div
                            key={idx}
                            className="bg-white p-3 rounded-xl border border-amber-200/80 space-y-1"
                          >
                            <div>
                              <span className="font-semibold text-amber-900">Claim:</span>{" "}
                              &ldquo;{fc.claim}&rdquo;
                            </div>
                            <div className="text-[#73738F]">
                              <span className="font-semibold text-[#171735]">Reason:</span>{" "}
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
                      <label className="block text-xs font-semibold text-[#171735] mb-1.5">
                        Generated Caption (Editable)
                      </label>
                      <textarea
                        rows={4}
                        value={caption}
                        onChange={(e) => setCaption(e.target.value)}
                        className="w-full px-3.5 py-2.5 border border-[#E8E8F5] rounded-xl text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#6338F5]/25 focus:border-[#6338F5]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#171735] mb-1.5">
                        Hashtags
                      </label>
                      <input
                        value={hashtagsText}
                        onChange={(e) => setHashtagsText(e.target.value)}
                        className="w-full px-3.5 py-2.5 border border-[#E8E8F5] rounded-xl text-sm text-[#6338F5] font-medium"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#171735] mb-1.5">
                        Call To Action (CTA)
                      </label>
                      <input
                        value={cta}
                        onChange={(e) => setCta(e.target.value)}
                        className="w-full px-3.5 py-2.5 border border-[#E8E8F5] rounded-xl text-sm"
                      />
                    </div>

                    <div className="flex gap-2">
                      <input
                        value={feedback}
                        onChange={(e) => setFeedback(e.target.value)}
                        placeholder="Revision note (e.g. shorter, remove unverified claims)"
                        className="flex-1 px-3.5 py-2 border border-[#E8E8F5] rounded-xl text-xs"
                      />
                      <button
                        type="button"
                        disabled={generating}
                        onClick={() => void handleGenerate(true)}
                        className="px-4 py-2 bg-violet-50 hover:bg-violet-100 text-[#6338F5] rounded-xl text-xs font-semibold cursor-pointer transition"
                      >
                        Regenerate
                      </button>
                    </div>

                    <label className="flex items-center gap-2 text-xs text-[#73738F] cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={simulateFailure}
                        onChange={(e) => setSimulateFailure(e.target.checked)}
                        className="rounded border-slate-300 text-[#6338F5]"
                      />
                      Simulate transient 503 error (tests BullMQ auto-retries)
                    </label>

                    <div className="grid grid-cols-2 gap-3 pt-1">
                      <button
                        type="button"
                        disabled={savingPost}
                        onClick={() => void handleSavePost(false)}
                        className="py-2.5 px-3 border border-[#E8E8F5] bg-white hover:bg-slate-50 text-[#171735] rounded-xl text-xs font-semibold cursor-pointer transition"
                      >
                        Save as Draft
                      </button>
                      <button
                        type="button"
                        disabled={savingPost}
                        onClick={() => void handleSavePost(true)}
                        className="py-2.5 px-3 bg-[#15152F] hover:bg-[#1f1f44] text-white rounded-xl text-xs font-semibold cursor-pointer transition"
                      >
                        {savingPost ? "Saving..." : "Submit for Approval"}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </section>

            {/* Right Column: Publishing Workflow & Post History */}
            <section ref={workflowRef} className="xl:col-span-7 space-y-4 min-w-0">
              <div className="bg-white rounded-[20px] border border-[#E8E8F5] shadow-sm p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="font-bold text-base text-[#171735] flex items-center gap-2">
                      <Layers className="w-4 h-4 text-[#6338F5]" />
                      Publishing Workflow &amp; Post History
                    </h2>
                    <p className="text-xs text-[#73738F] mt-0.5">
                      Review claims, approve content, and schedule or publish via BullMQ
                    </p>
                  </div>
                  <span className="text-xs font-semibold px-3 py-1 rounded-full bg-[#F7F7FF] border border-[#E8E8F5] text-[#6338F5]">
                    {posts.length} {posts.length === 1 ? "post" : "posts"}
                  </span>
                </div>

                {/* Horizontally Scrollable Status Filter Tabs */}
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
                  {FILTER_TABS.map((tab) => (
                    <button
                      key={tab.key}
                      onClick={() => setStatusFilter(tab.key)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition cursor-pointer shrink-0 ${
                        statusFilter === tab.key
                          ? "bg-gradient-to-r from-[#6338F5] to-[#4721C7] text-white shadow-sm"
                          : "bg-[#F7F7FF] text-[#73738F] hover:text-[#171735] hover:bg-violet-50 border border-[#E8E8F5]"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {loadingPosts ? (
                <div className="bg-white rounded-[20px] border border-[#E8E8F5] p-10 text-center text-sm text-[#73738F]">
                  Loading posts and job queues...
                </div>
              ) : posts.length === 0 ? (
                <div className="bg-white rounded-[20px] border border-[#E8E8F5] p-10 text-center text-sm text-[#73738F]">
                  No posts match this filter yet. Generate one in the AI Content Studio!
                </div>
              ) : (
                <div className="space-y-4">
                  {posts.map((post) => {
                    const isApproved = post.status === "APPROVED";
                    const isFailed = post.status === "FAILED";
                    const canEdit = !["PUBLISHED", "PROCESSING", "QUEUED"].includes(post.status);
                    const isExpanded = expandedPostId === post.id;
                    const claimsOpen = expandedClaimsId === post.id;

                    return (
                      <article
                        key={post.id}
                        className="bg-white rounded-[20px] border border-[#E8E8F5] shadow-sm hover:shadow-md transition-shadow p-6 space-y-4"
                      >
                        {/* Card Header */}
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="font-bold text-base text-[#171735]">
                                {post.businessName}
                              </h3>
                              {post.simulateFailure && (
                                <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-semibold">
                                  Retry Demo
                                </span>
                              )}
                            </div>
                            <p className="text-xs font-medium text-[#73738F]">{post.topic}</p>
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
                          <div className="bg-[#F7F7FF] p-4 rounded-2xl border border-[#E8E8F5] space-y-3">
                            <textarea
                              rows={3}
                              value={editCaption}
                              onChange={(e) => setEditCaption(e.target.value)}
                              className="w-full px-3.5 py-2.5 border border-[#E8E8F5] rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#6338F5]/25"
                            />
                            <input
                              value={editHashtags}
                              onChange={(e) => setEditHashtags(e.target.value)}
                              className="w-full px-3.5 py-2 border border-[#E8E8F5] rounded-xl text-xs bg-white"
                            />
                            <input
                              value={editCta}
                              onChange={(e) => setEditCta(e.target.value)}
                              className="w-full px-3.5 py-2 border border-[#E8E8F5] rounded-xl text-xs bg-white"
                            />
                            <div className="flex justify-end gap-2">
                              <button
                                onClick={() => setEditingPostId(null)}
                                className="px-3.5 py-1.5 text-xs font-semibold text-[#73738F] hover:bg-white rounded-xl cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                disabled={busyPostId === post.id}
                                onClick={() => void handleSaveEdit(post.id)}
                                className="px-4 py-1.5 text-xs bg-[#6338F5] text-white rounded-xl font-semibold cursor-pointer"
                              >
                                Save &amp; Re-validate
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="space-y-3">
                            <p className="text-sm text-[#171735]/90 leading-relaxed whitespace-pre-line">
                              {post.caption}
                            </p>

                            {/* Hashtag Chips */}
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Hash className="w-3.5 h-3.5 text-[#73738F] mr-0.5" />
                              {post.hashtags.map((tag, i) => (
                                <span
                                  key={i}
                                  className="px-2.5 py-0.5 rounded-full bg-[#F7F7FF] border border-[#E8E8F5] text-[#6338F5] text-xs font-medium"
                                >
                                  {tag}
                                </span>
                              ))}
                            </div>

                            {/* Highlighted CTA Box */}
                            <div className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-xl bg-[#F7F7FF] border border-[#E8E8F5] text-xs text-[#171735]">
                              <Megaphone className="w-3.5 h-3.5 text-[#6338F5] mt-0.5 shrink-0" />
                              <div>
                                <span className="font-semibold">CTA: </span>
                                <span className="text-[#73738F]">{post.cta}</span>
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

                        {/* Refined Claim Guard Warning Card */}
                        {post.validationStatus === "FLAGGED" && post.validationNotes && (
                          <div className="rounded-xl bg-amber-50/90 border border-amber-200/90 overflow-hidden">
                            <div className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950">
                              <div className="flex items-center gap-2 font-semibold">
                                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                                <span>{post.validationNotes.summary}</span>
                              </div>
                              {post.validationNotes.flaggedClaims?.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedClaimsId(claimsOpen ? null : post.id)
                                  }
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-amber-200 text-[11px] font-semibold text-amber-900 hover:bg-amber-100/50 cursor-pointer transition"
                                >
                                  Review Claims
                                  {claimsOpen ? (
                                    <ChevronUp className="w-3 h-3" />
                                  ) : (
                                    <ChevronDown className="w-3 h-3" />
                                  )}
                                </button>
                              )}
                            </div>

                            {claimsOpen && post.validationNotes.flaggedClaims?.length > 0 && (
                              <div className="px-3.5 pb-3 pt-1 space-y-2 border-t border-amber-200/70">
                                {post.validationNotes.flaggedClaims.map((fc, idx) => (
                                  <div
                                    key={idx}
                                    className="p-2.5 rounded-lg bg-white border border-amber-200/70 text-xs space-y-0.5"
                                  >
                                    <div className="font-semibold text-amber-950">
                                      &ldquo;{fc.claim}&rdquo;
                                    </div>
                                    <div className="text-[#73738F]">{fc.reason}</div>
                                    {fc.suggestion && (
                                      <div className="text-emerald-700 font-medium">
                                        Suggestion: {fc.suggestion}
                                      </div>
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}

                        {/* Reject Reason Input */}
                        {rejectingPostId === post.id && (
                          <div className="flex flex-wrap gap-2 bg-rose-50 p-3 rounded-xl border border-rose-200">
                            <input
                              value={rejectReason}
                              onChange={(e) => setRejectReason(e.target.value)}
                              placeholder="Enter rejection reason..."
                              className="flex-1 min-w-[180px] px-3 py-1.5 border border-rose-300 rounded-lg text-xs bg-white"
                            />
                            <button
                              onClick={() => void handleReject(post.id)}
                              disabled={busyPostId === post.id}
                              className="px-3.5 py-1.5 bg-rose-600 text-white rounded-lg text-xs font-semibold cursor-pointer"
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
                        <div className="pt-3 border-t border-[#E8E8F5] flex flex-wrap items-center justify-between gap-2.5">
                          <div className="flex flex-wrap items-center gap-2">
                            {["DRAFT", "PENDING_APPROVAL", "REJECTED"].includes(post.status) && (
                              <button
                                disabled={busyPostId === post.id}
                                onClick={() => void handleApprove(post.id)}
                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs cursor-pointer transition"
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
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-semibold cursor-pointer transition"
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
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F7F7FF] hover:bg-violet-50 border border-[#E8E8F5] text-[#171735] text-xs font-semibold cursor-pointer transition"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                                Edit
                              </button>
                            )}

                            {canEdit && (
                              <button
                                onClick={() => void handleDelete(post.id)}
                                disabled={busyPostId === post.id}
                                className="inline-flex items-center p-1.5 rounded-xl text-[#73738F] hover:text-rose-600 hover:bg-rose-50 text-xs cursor-pointer transition"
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
                                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-[#6338F5] to-[#4721C7] hover:opacity-95 text-white text-xs font-semibold shadow-xs cursor-pointer transition"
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
                                    className="px-2.5 py-1.5 border border-[#E8E8F5] rounded-xl text-xs bg-[#F7F7FF]"
                                  />
                                  <button
                                    disabled={busyPostId === post.id}
                                    onClick={() => void handlePublish(post.id, "SCHEDULED")}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold cursor-pointer transition"
                                  >
                                    <CalendarClock className="w-3.5 h-3.5" />
                                    Schedule
                                  </button>
                                </div>
                              </>
                            )}

                            <button
                              onClick={() => setExpandedPostId(isExpanded ? null : post.id)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F7F7FF] hover:bg-violet-50 border border-[#E8E8F5] text-[#171735] text-xs font-semibold cursor-pointer transition"
                            >
                              <History className="w-3.5 h-3.5 text-[#6338F5]" />
                              {isExpanded ? "Hide Details" : "Jobs & History"}
                            </button>
                          </div>
                        </div>

                        <div className="text-[11px] text-[#73738F] flex flex-wrap items-center justify-between gap-2">
                          <span>Created {new Date(post.createdAt).toLocaleString()}</span>
                          {post.approvedBy && (
                            <span className="text-emerald-700 font-medium">
                              Approved by {post.approvedBy}
                            </span>
                          )}
                        </div>

                        {/* Expanded Jobs & Approval History */}
                        {isExpanded && (
                          <div className="pt-4 border-t border-[#E8E8F5] grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                            <div className="space-y-2">
                              <div className="font-semibold text-[#171735] flex items-center gap-1.5">
                                <Server className="w-3.5 h-3.5 text-[#6338F5]" />
                                BullMQ Publish Jobs (Idempotent)
                              </div>
                              {post.publishJobs.length === 0 ? (
                                <div className="p-3 rounded-xl bg-[#F7F7FF] border border-[#E8E8F5] text-[#73738F]">
                                  No publish jobs enqueued yet (requires explicit approval).
                                </div>
                              ) : (
                                post.publishJobs.map((job) => (
                                  <div
                                    key={job.id}
                                    className="p-3 rounded-xl bg-[#F7F7FF] border border-[#E8E8F5] space-y-1.5"
                                  >
                                    <div className="flex items-center justify-between">
                                      <PlatformPill platform={job.platform} />
                                      <StatusBadge status={job.status} />
                                    </div>
                                    <div className="text-[#73738F]">
                                      Attempts:{" "}
                                      <span className="font-semibold text-[#171735]">
                                        {job.attempts}
                                      </span>
                                      /{job.maxAttempts}
                                    </div>
                                    <div className="text-[#73738F] font-mono text-[10px] break-all">
                                      Key: {job.idempotencyKey}
                                    </div>
                                    {job.scheduledFor && (
                                      <div className="text-[#6338F5] font-medium">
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
                              <div className="font-semibold text-[#171735] flex items-center gap-1.5">
                                <History className="w-3.5 h-3.5 text-[#6338F5]" />
                                Approval &amp; Audit History
                              </div>
                              <div className="space-y-2">
                                {post.approvalLogs.map((log) => (
                                  <div
                                    key={log.id}
                                    className="p-3 rounded-xl bg-[#F7F7FF] border border-[#E8E8F5] space-y-1"
                                  >
                                    <div className="flex items-center justify-between">
                                      <span className="font-semibold text-[#171735]">
                                        {log.action}
                                      </span>
                                      <span className="text-[10px] text-[#73738F]">
                                        {new Date(log.createdAt).toLocaleString()}
                                      </span>
                                    </div>
                                    {log.note && (
                                      <div className="text-[#73738F] leading-relaxed">
                                        {log.note}
                                      </div>
                                    )}
                                    <div className="text-[10px] text-[#73738F]">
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
        </div>
      </div>
    </div>
  );
}

function KpiCard({
  label,
  value,
  subtext,
  icon,
  iconBg,
}: {
  label: string;
  value: number;
  subtext: string;
  icon: React.ReactNode;
  iconBg: string;
}) {
  return (
    <div className="bg-white rounded-[20px] border border-[#E8E8F5] shadow-sm p-5 flex items-center gap-4">
      <div className={`p-3.5 rounded-2xl border shrink-0 ${iconBg}`}>{icon}</div>
      <div className="min-w-0">
        <div className="text-xs font-semibold text-[#73738F]">{label}</div>
        <div className="text-2xl sm:text-3xl font-bold text-[#171735] mt-0.5 tracking-tight">
          {value}
        </div>
        <div className="text-[11px] text-[#73738F] truncate mt-0.5">{subtext}</div>
      </div>
    </div>
  );
}
