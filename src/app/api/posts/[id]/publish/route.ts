import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { PublishPostSchema } from "@/lib/schemas";
import { enqueuePostPublishing } from "@/lib/queue";

export async function POST(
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

  const body = await req.json().catch(() => ({}));
  const parsed = PublishPostSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid publish payload", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  if (parsed.data.mode === "SCHEDULED") {
    if (!parsed.data.scheduledAt) {
      return NextResponse.json(
        { error: "scheduledAt ISO timestamp is required for scheduled publishing" },
        { status: 400 }
      );
    }
    const target = new Date(parsed.data.scheduledAt);
    if (Number.isNaN(target.getTime()) || target.getTime() <= Date.now()) {
      return NextResponse.json(
        { error: "scheduledAt must be a valid future date/time" },
        { status: 400 }
      );
    }
  }

  try {
    const result = await enqueuePostPublishing({
      postId: existing.id,
      mode: parsed.data.mode,
      scheduledAt: parsed.data.scheduledAt ? new Date(parsed.data.scheduledAt) : undefined,
    });

    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to enqueue publish jobs";
    const status = message.includes("approved") || message.includes("Rejected") ? 403 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
