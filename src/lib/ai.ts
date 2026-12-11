import { GoogleGenAI } from "@google/genai";

export interface GenerationInput {
  businessName: string;
  businessDetails: string;
  topic: string;
  targetAudience: string;
  tone: string;
  platforms: ("FACEBOOK" | "INSTAGRAM")[];
  feedback?: string;
}

export interface FlaggedClaim {
  claim: string;
  reason: string;
  severity: "high" | "medium";
  suggestion: string;
}

export interface ClaimValidationResult {
  isValid: boolean;
  flaggedClaims: FlaggedClaim[];
  summary: string;
}

export interface GeneratedPostContent {
  caption: string;
  hashtags: string[];
  cta: string;
  validation: ClaimValidationResult;
  modelUsed: string;
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured in environment variables");
  }
  return new GoogleGenAI({ apiKey });
}

function getModelName(): string {
  return process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
}

async function generateWithFallback(
  ai: GoogleGenAI,
  primaryModel: string,
  prompt: string,
  temperature: number
): Promise<{ text: string; modelUsed: string }> {
  const candidates = Array.from(
    new Set([primaryModel, "gemini-2.5-flash-lite", "gemini-2.0-flash"])
  );

  let lastError: unknown;
  for (const model of candidates) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const response = await ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            temperature,
            responseMimeType: "application/json",
          },
        });
        if (response.text) {
          return { text: response.text, modelUsed: model };
        }
      } catch (err) {
        lastError = err;
        const msg = err instanceof Error ? err.message : String(err);
        const isTransient = msg.includes("503") || msg.includes("429") || msg.includes("UNAVAILABLE");
        if (isTransient && attempt === 1) {
          await new Promise((r) => setTimeout(r, 1200));
          continue;
        }
        break; // move to next fallback model
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error("All Gemini model attempts failed");
}

function stripJsonFences(text: string): string {
  return text
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
}

/**
 * Deterministic heuristic check for high-risk marketing claims (percentages, guarantees,
 * certifications, rankings) that do not appear in the provided businessDetails.
 */
export function runHeuristicClaimCheck(
  content: { caption: string; cta: string; hashtags: string[] },
  businessDetails: string
): FlaggedClaim[] {
  const combined = `${content.caption} ${content.cta} ${content.hashtags.join(" ")}`;
  const normalizedDetails = businessDetails.toLowerCase();
  const flags: FlaggedClaim[] = [];

  const patterns: Array<{ regex: RegExp; reason: string; suggestion: string }> = [
    {
      regex: /\b(100%\s*(?:guaranteed|organic|natural|effective|pure|satisfaction)|money[- ]back guarantee)\b/gi,
      reason: "Absolute guarantee or 100% claim is not explicitly supported in business details.",
      suggestion: "Replace with softer, verifiable phrasing grounded in the business description.",
    },
    {
      regex: /(?:#1|number\s*1|best\s+in\s+the\s+world|world'?s\s+best|leading\s+global)\b/gi,
      reason: "Superlative ranking claim (#1 / world's best) requires verifiable evidence.",
      suggestion: "Focus on specific product strengths described in your business details.",
    },
    {
      regex: /\b(fda\s*approved|clinically\s*proven|doctor\s*recommended|iso\s*certified|award[- ]winning)\b/gi,
      reason: "Certification, clinical, or award claim must be explicitly stated in business details.",
      suggestion: "Remove unverified certifications or add them to Business Details if accurate.",
    },
    {
      regex: /\b\d{1,3}%\s*(?:off|discount|faster|better|more|less|free)\b/gi,
      reason: "Specific percentage discount or performance metric was not found in business details.",
      suggestion: "Verify the exact percentage or omit specific numeric promises.",
    },
  ];

  for (const rule of patterns) {
    const matches = combined.match(rule.regex);
    if (!matches) continue;
    for (const match of matches) {
      if (!normalizedDetails.includes(match.toLowerCase())) {
        flags.push({
          claim: match,
          reason: rule.reason,
          severity: "high",
          suggestion: rule.suggestion,
        });
      }
    }
  }

  return flags;
}

export async function validateClaimsAgainstBusinessDetails(
  content: { caption: string; cta: string; hashtags: string[] },
  businessName: string,
  businessDetails: string
): Promise<ClaimValidationResult> {
  const heuristicFlags = runHeuristicClaimCheck(content, businessDetails);

  try {
    const ai = getGeminiClient();
    const model = getModelName();

    const prompt = `You are a strict compliance and fact-checking validator for business social media posts.
Compare the generated social media post against the verified Business Details below.
Flag ANY factual claim, statistic, discount, guarantee, certification, award, shipping promise, or capability in the post that is NOT supported by the Business Name or Business Details.

Business Name: ${businessName}
Verified Business Details:
"""
${businessDetails}
"""

Post to Validate:
Caption: ${content.caption}
CTA: ${content.cta}
Hashtags: ${content.hashtags.join(" ")}

Return ONLY valid JSON with this exact shape:
{
  "isValid": boolean,
  "flaggedClaims": [
    {
      "claim": "exact phrase from the post",
      "reason": "why it is unsupported by the business details",
      "severity": "high" | "medium",
      "suggestion": "how to rewrite it truthfully"
    }
  ],
  "summary": "one sentence summary"
}`;

    const response = await ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        temperature: 0.1,
        responseMimeType: "application/json",
      },
    });

    const rawText = response.text ?? "{}";
    const parsed = JSON.parse(stripJsonFences(rawText)) as Partial<ClaimValidationResult>;
    const aiFlags: FlaggedClaim[] = Array.isArray(parsed.flaggedClaims) ? parsed.flaggedClaims : [];

    // Merge heuristic + AI flags, deduplicating by claim text
    const seen = new Set<string>();
    const mergedFlags: FlaggedClaim[] = [];
    for (const flag of [...heuristicFlags, ...aiFlags]) {
      const key = flag.claim.trim().toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      mergedFlags.push({
        claim: flag.claim,
        reason: flag.reason,
        severity: flag.severity === "medium" ? "medium" : "high",
        suggestion: flag.suggestion,
      });
    }

    return {
      isValid: mergedFlags.length === 0,
      flaggedClaims: mergedFlags,
      summary:
        mergedFlags.length === 0
          ? parsed.summary || "All claims are grounded in the provided business details."
          : `Found ${mergedFlags.length} potentially unsupported claim(s) that should be reviewed.`,
    };
  } catch (err) {
    // Fallback to deterministic heuristic result if AI validator is temporarily unavailable
    return {
      isValid: heuristicFlags.length === 0,
      flaggedClaims: heuristicFlags,
      summary:
        heuristicFlags.length === 0
          ? "Passed deterministic claim check (AI verifier fallback)."
          : `Flagged ${heuristicFlags.length} unsupported claim(s) via rule-based check.`,
    };
  }
}

export async function generateSocialContent(input: GenerationInput): Promise<GeneratedPostContent> {
  const ai = getGeminiClient();
  const model = getModelName();

  const feedbackBlock = input.feedback
    ? `\nUser revision instructions: "${input.feedback}"\nMake sure to address this feedback.`
    : "";

  const prompt = `You are an expert social media strategist. Generate a high-converting social media post tailored for ${input.platforms.join(" and ")}.

STRICT GROUNDING RULE:
Only make factual claims, offers, features, locations, timelines, or guarantees that are explicitly supported by the Business Details below. Do NOT invent discounts, certifications, awards, or statistics.

Business Name: ${input.businessName}
Business Details: ${input.businessDetails}
Content Topic: ${input.topic}
Target Audience: ${input.targetAudience}
Preferred Tone: ${input.tone}
Target Platforms: ${input.platforms.join(", ")}${feedbackBlock}

Return ONLY valid JSON with this exact structure:
{
  "caption": "Engaging, platform-appropriate post caption (no hashtags inside the caption)",
  "hashtags": ["#TagOne", "#TagTwo", "#TagThree", "#TagFour", "#TagFive"],
  "cta": "Clear, actionable call-to-action aligned with the business details"
}`;

  const { text: rawText, modelUsed } = await generateWithFallback(ai, model, prompt, 0.7);

  const parsed = JSON.parse(stripJsonFences(rawText)) as {
    caption?: string;
    hashtags?: string[];
    cta?: string;
  };

  if (!parsed.caption || !parsed.cta) {
    throw new Error("Gemini response missing required caption or CTA fields");
  }

  const hashtags = (Array.isArray(parsed.hashtags) ? parsed.hashtags : [])
    .map((h) => (h.startsWith("#") ? h.trim() : `#${h.trim()}`))
    .filter((h) => h.length > 1)
    .slice(0, 12);

  const normalizedContent = {
    caption: parsed.caption.trim(),
    hashtags: hashtags.length > 0 ? hashtags : ["#SocialMedia", "#Business"],
    cta: parsed.cta.trim(),
  };

  const validation = await validateClaimsAgainstBusinessDetails(
    normalizedContent,
    input.businessName,
    input.businessDetails
  );

  return {
    ...normalizedContent,
    validation,
    modelUsed,
  };
}
