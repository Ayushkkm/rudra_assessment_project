import { PrismaClient, Platform, PostStatus, ValidationStatus, ApprovalAction, JobStatus } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const demoEmail = process.env.DEMO_USER_EMAIL || "demo@rudraomniverse.com";
  const demoPassword = process.env.DEMO_USER_PASSWORD || "RudraDemo@2026";
  const passwordHash = await bcrypt.hash(demoPassword, 10);

  const user = await prisma.user.upsert({
    where: { email: demoEmail },
    update: { name: "Ayush (Demo Reviewer)", passwordHash },
    create: {
      email: demoEmail,
      name: "Ayush (Demo Reviewer)",
      passwordHash,
      role: "ADMIN",
    },
  });

  const existingPosts = await prisma.post.count({ where: { userId: user.id } });
  if (existingPosts === 0) {
    const publishedPost = await prisma.post.create({
      data: {
        userId: user.id,
        businessName: "GreenLeaf Artisanal Tea",
        businessDetails:
          "Small-batch loose-leaf organic Assam and Darjeeling teas, sourced directly from family-owned estates in India. Ships nationwide within 3-5 business days.",
        topic: "Autumn Harvest First-Flush Darjeeling Launch",
        targetAudience: "Specialty tea lovers and mindful remote professionals aged 24-45",
        tone: "Warm, authentic, and refined",
        platforms: [Platform.INSTAGRAM, Platform.FACEBOOK],
        caption:
          "Slow mornings deserve a cup worth savoring. Our Autumn Harvest loose-leaf Darjeeling is freshly packed from family-owned estates and ready to steep.",
        hashtags: ["#DarjeelingTea", "#LooseLeafTea", "#MorningRitual", "#ArtisanalTea"],
        cta: "Explore the Autumn Harvest collection at our online store today.",
        validationStatus: ValidationStatus.PASSED,
        validationNotes: {
          isValid: true,
          flaggedClaims: [],
          summary: "All claims align with provided business details.",
        },
        status: PostStatus.PUBLISHED,
        approvedAt: new Date(Date.now() - 1000 * 60 * 60 * 3),
        approvedBy: demoEmail,
        publishedAt: new Date(Date.now() - 1000 * 60 * 60 * 2),
        approvalLogs: {
          create: [
            {
              action: ApprovalAction.GENERATED,
              actorEmail: demoEmail,
              note: "Initial AI generation via Gemini",
            },
            {
              action: ApprovalAction.APPROVED,
              actorEmail: demoEmail,
              note: "Verified claims and approved for immediate publishing.",
            },
          ],
        },
        publishJobs: {
          create: [
            {
              platform: Platform.INSTAGRAM,
              idempotencyKey: "seed-ig-published-1",
              status: JobStatus.PUBLISHED,
              attempts: 1,
              maxAttempts: 3,
              externalPostId: "ig_mock_98412034",
              providerResponse: {
                provider: "MockMetaGraphAPI",
                platform: "INSTAGRAM",
                permalink: "https://instagram.example.com/p/ig_mock_98412034",
              },
              startedAt: new Date(Date.now() - 1000 * 60 * 60 * 2 - 2000),
              completedAt: new Date(Date.now() - 1000 * 60 * 60 * 2),
            },
            {
              platform: Platform.FACEBOOK,
              idempotencyKey: "seed-fb-published-1",
              status: JobStatus.PUBLISHED,
              attempts: 1,
              maxAttempts: 3,
              externalPostId: "fb_mock_55120987",
              providerResponse: {
                provider: "MockMetaGraphAPI",
                platform: "FACEBOOK",
                permalink: "https://facebook.example.com/posts/fb_mock_55120987",
              },
              startedAt: new Date(Date.now() - 1000 * 60 * 60 * 2 - 2000),
              completedAt: new Date(Date.now() - 1000 * 60 * 60 * 2),
            },
          ],
        },
      },
    });

    await prisma.post.create({
      data: {
        userId: user.id,
        businessName: "PulseFit Studio",
        businessDetails:
          "Boutique strength and mobility studio in Bengaluru offering small-group 45-minute coaching sessions.",
        topic: "Weekend Mobility & Recovery Workshop",
        targetAudience: "Busy tech professionals and runners in Bengaluru",
        tone: "Energetic and encouraging",
        platforms: [Platform.INSTAGRAM],
        caption:
          "Stiff shoulders from a week at the desk? Join our 45-minute weekend mobility session in Bengaluru to move better and recover smarter.",
        hashtags: ["#BengaluruFitness", "#MobilityTraining", "#PulseFitStudio", "#Recovery"],
        cta: "Reserve your spot for Saturday's small-group session.",
        validationStatus: ValidationStatus.PASSED,
        validationNotes: {
          isValid: true,
          flaggedClaims: [],
          summary: "All claims verified against business details.",
        },
        status: PostStatus.PENDING_APPROVAL,
        approvalLogs: {
          create: [
            {
              action: ApprovalAction.GENERATED,
              actorEmail: demoEmail,
              note: "Generated in AI Studio",
            },
          ],
        },
      },
    });

    console.log(`Seeded demo user (${demoEmail}) and sample posts (${publishedPost.id}).`);
  }
}

main()
  .catch((err) => {
    console.error("Seed error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
