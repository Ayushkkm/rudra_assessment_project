import { NextRequest, NextResponse } from "next/server";
import { ApprovalAction, PostStatus } from "@prisma/client";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { RejectDecisionSchema } from "@/lib/schemas";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const post = await prisma.post.findFirst({
    where: { id, userId: user.userId },
  });

  if (!post) {
    return NextResponse.json({ error: "Post not found" }, { status: 404 });
  }

  if (post.status === PostStatus.PUBLISHED || post.status === PostStatus.PROCESSING) {
    return NextResponse.json(
      { error: "Cannot reject a post that is already processing or published." },
      { status: 409 }
    );
  }

  const body = await req.json().catch(() => ({}));
  const parsed = RejectDecisionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Rejection reason is required", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const updated = await prisma.post.update({
    where: { id: post.id },
    data: {
      status: PostStatus.REJECTED,
      approvedAt: null,
      approvedBy: null,
      rejectionReason: parsed.data.reason,
      approvalLogs: {
        create: {
          action: ApprovalAction.REJECTED,
          actorEmail: user.email,
          note: parsed.data.reason,
        },
      },
    },
    include: {
      approvalLogs: { orderBy: { createdAt: "desc" } },
      publishJobs: { orderBy: { createdAt: "desc" } },
    },
  });

  return NextResponse.json({ post: updated });
}
