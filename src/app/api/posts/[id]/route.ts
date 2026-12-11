import { NextRequest, NextResponse } from "next/server";
import { ApprovalAction, PostStatus, ValidationStatus } from "@prisma/client";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { UpdatePostSchema } from "@/lib/schemas";
import { validateClaimsAgainstBusinessDetails } from "@/lib/ai";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const post = await prisma.post.findFirst({
    where: { id, userId: user.userId },
    include: {
      approvalLogs: { orderBy: { createdAt: "desc" } },
      publishJobs: { orderBy: { createdAt: "desc" } },
    },
  });

  if (!post) {
    return NextResponse.json({ error: "Post not found" }, { status: 404 });
  }

  return NextResponse.json({ post });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const existing = await prisma.post.findFirst({
    where: { id, userId: user.userId },
  });

  if (!existing) {
    return NextResponse.json({ error: "Post not found" }, { status: 404 });
  }

  if (existing.status === PostStatus.PUBLISHED || existing.status === PostStatus.PROCESSING) {
    return NextResponse.json(
      { error: "Cannot edit a post that is already processing or published." },
      { status: 409 }
    );
  }

  try {
    const body = await req.json();
    const parsed = UpdatePostSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const nextCaption = data.caption ?? existing.caption;
    const nextCta = data.cta ?? existing.cta;
    const nextHashtags = (data.hashtags ?? existing.hashtags).map((h) =>
      h.startsWith("#") ? h : `#${h}`
    );

    const contentChanged =
      data.caption !== undefined || data.cta !== undefined || data.hashtags !== undefined;

    const validation = contentChanged
      ? await validateClaimsAgainstBusinessDetails(
          { caption: nextCaption, cta: nextCta, hashtags: nextHashtags },
          existing.businessName,
          existing.businessDetails
        )
      : null;

    // Editing content invalidates prior approval so changes must be explicitly re-approved
    const nextStatus = contentChanged
      ? data.submitForApproval === false
        ? PostStatus.DRAFT
        : PostStatus.PENDING_APPROVAL
      : data.submitForApproval
        ? PostStatus.PENDING_APPROVAL
        : existing.status;

    const updated = await prisma.post.update({
      where: { id: existing.id },
      data: {
        caption: nextCaption,
        cta: nextCta,
        hashtags: nextHashtags,
        platforms: data.platforms ?? existing.platforms,
        simulateFailure: data.simulateFailure ?? existing.simulateFailure,
        status: nextStatus,
        ...(contentChanged
          ? {
              approvedAt: null,
              approvedBy: null,
              rejectionReason: null,
            }
          : {}),
        ...(validation
          ? {
              validationStatus: validation.isValid
                ? ValidationStatus.PASSED
                : ValidationStatus.FLAGGED,
              validationNotes: validation as unknown as object,
            }
          : {}),
        approvalLogs: {
          create: {
            action: ApprovalAction.EDITED,
            actorEmail: user.email,
            note:
              data.note ||
              (contentChanged
                ? "Post content edited; re-approval required."
                : "Updated post settings"),
            snapshot: {
              caption: nextCaption,
              hashtags: nextHashtags,
              cta: nextCta,
            },
          },
        },
      },
      include: {
        approvalLogs: { orderBy: { createdAt: "desc" } },
        publishJobs: { orderBy: { createdAt: "desc" } },
      },
    });

    return NextResponse.json({ post: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update post" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const existing = await prisma.post.findFirst({
    where: { id, userId: user.userId },
  });

  if (!existing) {
    return NextResponse.json({ error: "Post not found" }, { status: 404 });
  }

  if (existing.status === PostStatus.PROCESSING || existing.status === PostStatus.QUEUED) {
    return NextResponse.json(
      { error: "Cannot delete a post while publishing jobs are active." },
      { status: 409 }
    );
  }

  await prisma.post.delete({ where: { id: existing.id } });
  return NextResponse.json({ deleted: true });
}
