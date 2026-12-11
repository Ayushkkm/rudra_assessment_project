import { Queue } from "bullmq";
import IORedis from "ioredis";
import { JobStatus, Platform, PostStatus } from "@prisma/client";
import { prisma } from "./prisma";
import { assertPostApproved } from "./publisher";

export const PUBLISH_QUEUE_NAME = "social-publish-jobs";

export interface PublishJobPayload {
  publishJobId: string;
  postId: string;
  platform: Platform;
  idempotencyKey: string;
}

let sharedRedis: IORedis | null = null;
let sharedQueue: Queue<PublishJobPayload> | null = null;

export function getRedisConnection(): IORedis {
  if (!sharedRedis) {
    const redisUrl = process.env.REDIS_URL || "redis://localhost:6379";
    sharedRedis = new IORedis(redisUrl, {
      maxRetriesPerRequest: null,
      enableReadyCheck: false,
    });
  }
  return sharedRedis;
}

export function getPublishQueue(): Queue<PublishJobPayload> {
  if (!sharedQueue) {
    sharedQueue = new Queue<PublishJobPayload>(PUBLISH_QUEUE_NAME, {
      connection: getRedisConnection() as unknown as import("bullmq").ConnectionOptions,
      defaultJobOptions: {
        attempts: 3,
        backoff: {
          type: "exponential",
          delay: 3000,
        },
        removeOnComplete: 100,
        removeOnFail: 200,
      },
    });
  }
  return sharedQueue;
}

export function buildIdempotencyKey(postId: string, platform: Platform): string {
  return `publish-${postId}-${platform}`;
}

export async function enqueuePostPublishing(options: {
  postId: string;
  mode: "IMMEDIATE" | "SCHEDULED";
  scheduledAt?: Date;
}) {
  const post = await prisma.post.findUnique({
    where: { id: options.postId },
    include: { publishJobs: true },
  });

  if (!post) {
    throw new Error("Post not found");
  }

  // Enforce explicit approval before any publishing or scheduling
  assertPostApproved(post);

  const now = Date.now();
  const targetTime =
    options.mode === "SCHEDULED" && options.scheduledAt
      ? options.scheduledAt.getTime()
      : now;
  const delayMs = Math.max(0, targetTime - now);
  const isScheduled = delayMs > 1000;

  const queue = getPublishQueue();
  const createdOrExistingJobs = [];

  for (const platform of post.platforms) {
    const idempotencyKey = buildIdempotencyKey(post.id, platform);
    const existing = await prisma.publishJob.findUnique({
      where: { idempotencyKey },
    });

    // Idempotency: if already published or actively queued/scheduled/processing, do not duplicate
    if (
      existing &&
      (existing.status === JobStatus.PUBLISHED ||
        existing.status === JobStatus.PROCESSING ||
        existing.status === JobStatus.QUEUED ||
        existing.status === JobStatus.SCHEDULED)
    ) {
      createdOrExistingJobs.push({
        job: existing,
        deduplicated: true,
      });
      continue;
    }

    const jobRecord = existing
      ? await prisma.publishJob.update({
          where: { id: existing.id },
          data: {
            status: isScheduled ? JobStatus.SCHEDULED : JobStatus.QUEUED,
            scheduledFor: isScheduled ? new Date(targetTime) : null,
            lastError: null,
            completedAt: null,
          },
        })
      : await prisma.publishJob.create({
          data: {
            postId: post.id,
            platform,
            idempotencyKey,
            status: isScheduled ? JobStatus.SCHEDULED : JobStatus.QUEUED,
            scheduledFor: isScheduled ? new Date(targetTime) : null,
            maxAttempts: 3,
          },
        });

    const bullJob = await queue.add(
      `publish-${platform.toLowerCase()}`,
      {
        publishJobId: jobRecord.id,
        postId: post.id,
        platform,
        idempotencyKey,
      },
      {
        jobId: existing ? `${idempotencyKey}-retry-${Date.now()}` : idempotencyKey,
        delay: delayMs,
        attempts: 3,
        backoff: {
          type: "exponential",
          delay: 3000,
        },
      }
    );

    const updatedJob = await prisma.publishJob.update({
      where: { id: jobRecord.id },
      data: { bullmqJobId: String(bullJob.id) },
    });

    createdOrExistingJobs.push({
      job: updatedJob,
      deduplicated: false,
    });
  }

  const updatedPost = await prisma.post.update({
    where: { id: post.id },
    data: {
      status: isScheduled ? PostStatus.SCHEDULED : PostStatus.QUEUED,
      scheduledAt: isScheduled ? new Date(targetTime) : null,
    },
    include: {
      publishJobs: true,
      approvalLogs: { orderBy: { createdAt: "desc" } },
    },
  });

  return {
    post: updatedPost,
    jobs: createdOrExistingJobs,
  };
}
