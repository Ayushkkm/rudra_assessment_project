import { describe, expect, it } from "vitest";
import { runHeuristicClaimCheck } from "../ai";
import { assertPostApproved, mockPublishToPlatform } from "../publisher";
import { buildIdempotencyKey } from "../queue";
import { GenerateContentSchema, PublishPostSchema } from "../schemas";
import { signSessionToken, verifySessionToken } from "../auth";

describe("Claim Validation Guardrails", () => {
  it("flags unsupported guarantees, rankings, and percentage discounts", () => {
    const flags = runHeuristicClaimCheck(
      {
        caption: "Try our #1 world's best organic tea! 100% guaranteed results and 50% off today.",
        cta: "Order our FDA approved blend now!",
        hashtags: ["#Tea"],
      },
      "Small-batch loose-leaf Assam tea roasted and packed in India."
    );

    expect(flags.length).toBeGreaterThanOrEqual(3);
    expect(flags.some((f) => f.claim.toLowerCase().includes("100%"))).toBe(true);
    expect(flags.some((f) => f.claim.toLowerCase().includes("fda"))).toBe(true);
  });

  it("passes when claims are explicitly supported in business details", () => {
    const flags = runHeuristicClaimCheck(
      {
        caption: "Freshly packed loose-leaf Assam tea shipped within 3-5 business days.",
        cta: "Visit our online store to order.",
        hashtags: ["#AssamTea", "#LooseLeaf"],
      },
      "Small-batch loose-leaf Assam tea packed in India. Ships within 3-5 business days."
    );

    expect(flags).toHaveLength(0);
  });
});

describe("Approval Gate & Idempotency", () => {
  it("blocks publishing when post is not approved", () => {
    expect(() =>
      assertPostApproved({ status: "PENDING_APPROVAL", approvedAt: null })
    ).toThrow(/explicitly approved/i);

    expect(() =>
      assertPostApproved({ status: "REJECTED", approvedAt: new Date() })
    ).toThrow(/Rejected posts/i);
  });

  it("allows publishing when post is explicitly approved", () => {
    expect(() =>
      assertPostApproved({ status: "APPROVED", approvedAt: new Date() })
    ).not.toThrow();
  });

  it("generates deterministic idempotency keys per post and platform", () => {
    const k1 = buildIdempotencyKey("post_123", "INSTAGRAM");
    const k2 = buildIdempotencyKey("post_123", "INSTAGRAM");
    const k3 = buildIdempotencyKey("post_123", "FACEBOOK");

    expect(k1).toBe(k2);
    expect(k1).not.toBe(k3);
  });

  it("simulates transient failure on early attempts and succeeds on attempt 3", async () => {
    await expect(
      mockPublishToPlatform({
        postId: "post_1",
        platform: "FACEBOOK",
        businessName: "Test Biz",
        caption: "Hello world",
        hashtags: ["#Test"],
        cta: "Shop now",
        idempotencyKey: "publish-post_1-FACEBOOK",
        attemptNumber: 1,
        simulateFailure: true,
      })
    ).rejects.toThrow(/Transient 503/);

    const receipt = await mockPublishToPlatform({
      postId: "post_1",
      platform: "FACEBOOK",
      businessName: "Test Biz",
      caption: "Hello world",
      hashtags: ["#Test"],
      cta: "Shop now",
      idempotencyKey: "publish-post_1-FACEBOOK",
      attemptNumber: 3,
      simulateFailure: true,
    });

    expect(receipt.mock).toBe(true);
    expect(receipt.provider).toBe("MockMetaGraphAPI");
    expect(receipt.externalPostId).toMatch(/^fb_mock_/);
  });
});

describe("API Schema Validation & Auth Tokens", () => {
  it("validates generation input and rejects empty business details", () => {
    const bad = GenerateContentSchema.safeParse({
      businessName: "A",
      businessDetails: "short",
      topic: "Launch",
      targetAudience: "Devs",
      tone: "Friendly",
      platforms: [],
    });
    expect(bad.success).toBe(false);
  });

  it("validates publish mode enum", () => {
    expect(PublishPostSchema.safeParse({ mode: "IMMEDIATE" }).success).toBe(true);
    expect(PublishPostSchema.safeParse({ mode: "INVALID" }).success).toBe(false);
  });

  it("signs and verifies HMAC session tokens", () => {
    const token = signSessionToken({
      userId: "user_1",
      email: "demo@rudraomniverse.com",
      name: "Demo",
      role: "ADMIN",
    });
    const decoded = verifySessionToken(token);
    expect(decoded?.email).toBe("demo@rudraomniverse.com");
    expect(verifySessionToken(`${token}tampered`)).toBeNull();
  });
});
