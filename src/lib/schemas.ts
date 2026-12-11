import { z } from "zod";

export const PlatformEnum = z.enum(["FACEBOOK", "INSTAGRAM"]);

export const LoginSchema = z.object({
  email: z.string().email("Valid email is required"),
  password: z.string().min(6, "Password must be at least 6 characters"),
});

export const GenerateContentSchema = z.object({
  businessName: z.string().trim().min(2, "Business name is required").max(120),
  businessDetails: z
    .string()
    .trim()
    .min(15, "Provide enough business details so claims can be verified")
    .max(3000),
  topic: z.string().trim().min(3, "Content topic is required").max(300),
  targetAudience: z.string().trim().min(3, "Target audience is required").max(300),
  tone: z.string().trim().min(2, "Preferred tone is required").max(120),
  platforms: z.array(PlatformEnum).min(1, "Select at least one platform"),
  feedback: z.string().trim().max(500).optional(),
});

export const CreatePostSchema = GenerateContentSchema.extend({
  caption: z.string().trim().min(5, "Caption is required").max(2200),
  hashtags: z.array(z.string().trim().min(2).max(60)).min(1).max(20),
  cta: z.string().trim().min(2, "CTA is required").max(300),
  submitForApproval: z.boolean().optional().default(true),
  simulateFailure: z.boolean().optional().default(false),
});

export const UpdatePostSchema = z.object({
  caption: z.string().trim().min(5).max(2200).optional(),
  hashtags: z.array(z.string().trim().min(2).max(60)).min(1).max(20).optional(),
  cta: z.string().trim().min(2).max(300).optional(),
  platforms: z.array(PlatformEnum).min(1).optional(),
  simulateFailure: z.boolean().optional(),
  submitForApproval: z.boolean().optional(),
  note: z.string().trim().max(500).optional(),
});

export const ApprovalDecisionSchema = z.object({
  note: z.string().trim().max(500).optional(),
});

export const RejectDecisionSchema = z.object({
  reason: z.string().trim().min(3, "Rejection reason is required").max(500),
});

export const PublishPostSchema = z.object({
  mode: z.enum(["IMMEDIATE", "SCHEDULED"]),
  scheduledAt: z.string().datetime().optional(),
});
