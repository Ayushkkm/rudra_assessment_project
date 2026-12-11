import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { GenerateContentSchema } from "@/lib/schemas";
import { generateSocialContent } from "@/lib/ai";

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const parsed = GenerateContentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const generated = await generateSocialContent(parsed.data);
    return NextResponse.json(generated);
  } catch (err) {
    console.error("[AI Generate Error]:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to generate AI content" },
      { status: 500 }
    );
  }
}
