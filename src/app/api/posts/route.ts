import { NextRequest, NextResponse } from "next/server";
import { ApprovalAction, JobStatus, PostStatus, ValidationStatus } from "@prisma/client";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { CreatePostSchema } from "@/lib/schemas";
import { validateClaimsAgainstBusinessDetails } from "@/lib/ai";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const statusParam = req.nextUrl.searchParams.get("status");
    const validStatuses = Object.values(PostStatus);
    const statusFilter =
      statusParam && validStatuses.includes(statusParam as PostStatus)
        ? (statusParam as PostStatus)
        : undefined;

    const allUserPosts = await prisma.post.findMany({
      where: { userId: user.userId },
      include: {
        approvalLogs: { orderBy: { createdAt: "desc" } },
        publishJobs: { orderBy: { createdAt: "desc" } },
      },
      orderBy: { createdAt: "desc" },
    });

    const posts = statusFilter
      ? allUserPosts.filter((p) => p.status === statusFilter)
      : allUserPosts;

    const totalPosts = allUserPosts.length;
    const scheduledPosts = allUserPosts.filter(
      (p) => p.status === PostStatus.SCHEDULED
    ).length;
    const publishedPosts = allUserPosts.filter(
      (p) => p.status === PostStatus.PUBLISHED
    ).length;
    const failedJobs = allUserPosts.reduce(
      (acc, p) =>
        acc + p.publishJobs.filter((j) => j.status === JobStatus.FAILED).length,
      0
    );

    return NextResponse.json({
      metrics: {
        totalPosts,
        scheduledPosts,
        publishedPosts,
        failedJobs,
      },
      posts,
    });
  } catch (err) {
    console.error("[GET /api/posts Error]:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load posts" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const parsed = CreatePostSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const validation = await validateClaimsAgainstBusinessDetails(
      {
        caption: data.caption,
        cta: data.cta,
        hashtags: data.hashtags,
      },
      data.businessName,
      data.businessDetails
    );

    const initialStatus = data.submitForApproval
      ? PostStatus.PENDING_APPROVAL
      : PostStatus.DRAFT;

    const post = await prisma.post.create({
      data: {
        userId: user.userId,
        businessName: data.businessName,
        businessDetails: data.businessDetails,
        topic: data.topic,
        targetAudience: data.targetAudience,
        tone: data.tone,
        platforms: data.platforms,
        caption: data.caption,
        hashtags: data.hashtags.map((h) => (h.startsWith("#") ? h : `#${h}`)),
        cta: data.cta,
        validationStatus: validation.isValid
          ? ValidationStatus.PASSED
          : ValidationStatus.FLAGGED,
        validationNotes: validation as unknown as object,
        status: initialStatus,
        simulateFailure: data.simulateFailure,
        approvalLogs: {
          create: [
            {
              action: ApprovalAction.GENERATED,
              actorEmail: user.email,
              note: "Created in AI Content Studio",
              snapshot: {
                caption: data.caption,
                hashtags: data.hashtags,
                cta: data.cta,
              },
            },
            ...(data.submitForApproval
              ? [
                  {
                    action: ApprovalAction.SUBMITTED,
                    actorEmail: user.email,
                    note: "Submitted for explicit approval",
                  },
                ]
              : []),
          ],
        },
      },
      include: {
        approvalLogs: { orderBy: { createdAt: "desc" } },
        publishJobs: true,
      },
    });

    return NextResponse.json({ post }, { status: 201 });
  } catch (err) {
    console.error("[Create Post Error]:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save post" },
      { status: 500 }
    );
  }
}
