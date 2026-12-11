import { Worker } from "bullmq";
import { PUBLISH_QUEUE_NAME, PublishJobPayload, getRedisConnection } from "../lib/queue";
import { processPublishJobRecord } from "../lib/publisher";
import { prisma } from "../lib/prisma";

console.log("[Worker] Starting BullMQ social publishing worker...");

const worker = new Worker<PublishJobPayload>(
  PUBLISH_QUEUE_NAME,
  async (job) => {
    const attemptNumber = job.attemptsMade + 1;
    const maxAttempts = job.opts.attempts ?? 3;

    console.log(
      `[Worker] Processing job ${job.id} (${job.data.platform}) attempt ${attemptNumber}/${maxAttempts}`
    );

    const result = await processPublishJobRecord(
      job.data.publishJobId,
      attemptNumber,
      maxAttempts
    );

    console.log(`[Worker] Completed job ${job.id}:`, result);
    return result;
  },
  {
    connection: getRedisConnection() as unknown as import("bullmq").ConnectionOptions,
    concurrency: 5,
  }
);

worker.on("failed", (job, err) => {
  console.error(
    `[Worker] Job ${job?.id ?? "unknown"} failed (attempt ${(job?.attemptsMade ?? 0)}): ${err.message}`
  );
});

worker.on("error", (err) => {
  console.error("[Worker] Redis/BullMQ error:", err.message);
});

async function shutdown() {
  console.log("[Worker] Shutting down gracefully...");
  await worker.close();
  await prisma.$disconnect();
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
