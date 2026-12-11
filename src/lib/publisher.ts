import crypto from "node:crypto";
import { JobStatus, Platform, PostStatus } from "@prisma/client";
import { prisma } from "./prisma";

export interface MockPublishPayload {
  postId: string;
  platform: Platform;
  businessName: string;
  caption: string;
  hashtags: string[];
  cta: string;
  idempotencyKey: string;
  attemptNumber: number;
  simulateFailure: boolean;
}

export interface MockPublishReceipt {
  provider: "MockMetaGraphAPI";
  platform: Platform;
  externalPostId: string;
  permalink: string;
  publishedAt: string;
  idempotencyKey: string;
  mock: true;
}

/**
 * Clearly labelled Mock Publishing Provider for Facebook and Instagram.
 * Simulates network latency, payload formatting, and optional transient errors
 * to demonstrate BullMQ automatic retries and idempotency.
 */
export async function mockPublishToPlatform(
  payload: MockPublishPayload
): Promise<MockPublishReceipt> {
  await new Promise((resolve) => setTimeout(resolve, 450));

  if (payload.platform === "INSTAGRAM" && payload.caption.length > 2200) {
    throw new Error("Instagram caption exceeds 2200 character limit");
  }

  // When simulateFailure is enabled, fail attempts 1 & 2 to demonstrate BullMQ retries,
  // then succeed on attempt 3 (or fail permanently if maxAttempts is 2).
  if (payload.simulateFailure && payload.attemptNumber < 3) {
    throw new Error(
      `[MockMetaGraphAPI] Transient 503 error on ${payload.platform} (attempt ${payload.attemptNumber}/3) — scheduled for automatic retry`
    );
  }

  const shortHash = crypto
    .createHash("sha256")
    .update(payload.idempotencyKey)
    .digest("hex")
    .slice(0, 10);

  const prefix = payload.platform === "INSTAGRAM" ? "ig_mock" : "fb_mock";
  const externalPostId = `${prefix}_${shortHash}`;
  const permalink =
    payload.platform === "INSTAGRAM"
      ? `https://instagram.example.com/p/${externalPostId}`
      : `https://facebook.example.com/posts/${externalPostId}`;

  return {
    provider: "MockMetaGraphAPI",
    platform: payload.platform,
    externalPostId,
    permalink,
    publishedAt: new Date().toISOString(),
    idempotencyKey: payload.idempotencyKey,
    mock: true,
  };
}

/**
 * Checks whether a post is eligible to be published (must be explicitly approved).
 */
export function assertPostApproved(post: {
  status: PostStatus;
  approvedAt: Date | null;
}): void {
  if (post.status === "REJECTED") {
    throw new Error("Rejected posts cannot be published.");
  }
  if (!post.approvedAt) {
    throw new Error("Post must be explicitly approved before publishing.");
  }
}

export async function processPublishJobRecord(
  publishJobId: string,
  attemptNumber: number,
  maxAttempts: number
): Promise<MockPublishReceipt | { skipped: true; reason: string }> {
  const jobRecord = await prisma.publishJob.findUnique({
    where: { id: publishJobId },
    include: { post: true },
  });

  if (!jobRecord) {
    throw new Error(`PublishJob ${publishJobId} not found`);
  }

  // Idempotency guard: never double-publish an already published job
  if (jobRecord.status === JobStatus.PUBLISHED && jobRecord.externalPostId) {
    return {
      skipped: true,
      reason: `Idempotency guard: already published as ${jobRecord.externalPostId}`,
    };
  }

  // Strict approval gate
  assertPostApproved(jobRecord.post);

  await prisma.$transaction([
    prisma.publishJob.update({
      where: { id: jobRecord.id },
      data: {
        status: JobStatus.PROCESSING,
        attempts: attemptNumber,
        startedAt: jobRecord.startedAt ?? new Date(),
        lastError: null,
      },
    }),
    prisma.post.update({
      where: { id: jobRecord.postId },
      data: { status: PostStatus.PROCESSING },
    }),
  ]);

  try {
    const receipt = await mockPublishToPlatform({
      postId: jobRecord.postId,
      platform: jobRecord.platform,
      businessName: jobRecord.post.businessName,
      caption: jobRecord.post.caption,
      hashtags: jobRecord.post.hashtags,
      cta: jobRecord.post.cta,
      idempotencyKey: jobRecord.idempotencyKey,
      attemptNumber,
      simulateFailure: jobRecord.post.simulateFailure,
    });

    await prisma.publishJob.update({
      where: { id: jobRecord.id },
      data: {
        status: JobStatus.PUBLISHED,
        externalPostId: receipt.externalPostId,
        providerResponse: receipt as unknown as object,
        completedAt: new Date(),
        lastError: null,
      },
    });

    // Update parent Post status based on all its PublishJobs
    const siblingJobs = await prisma.publishJob.findMany({
      where: { postId: jobRecord.postId },
      select: { status: true },
    });

    const allPublished = siblingJobs.every((j) => j.status === JobStatus.PUBLISHED);
    const anyFailed = siblingJobs.some((j) => j.status === JobStatus.FAILED);

    await prisma.post.update({
      where: { id: jobRecord.postId },
      data: {
        status: allPublished
          ? PostStatus.PUBLISHED
          : anyFailed
            ? PostStatus.FAILED
            : PostStatus.PROCESSING,
        publishedAt: allPublished ? new Date() : undefined,
      },
    });

    return receipt;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown publishing error";
    const isFinalAttempt = attemptNumber >= maxAttempts;

    await prisma.publishJob.update({
      where: { id: jobRecord.id },
      data: {
        status: isFinalAttempt ? JobStatus.FAILED : JobStatus.QUEUED,
        attempts: attemptNumber,
        lastError: message,
        completedAt: isFinalAttempt ? new Date() : null,
      },
    });

    if (isFinalAttempt) {
      await prisma.post.update({
        where: { id: jobRecord.postId },
        data: { status: PostStatus.FAILED },
      });
    }

    throw err;
  }
}
