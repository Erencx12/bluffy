import { NextResponse } from "next/server";
import { aiAvailable } from "@/lib/ai";
import { authenticatedUser, apiErrorResponse } from "@/lib/security";

export async function GET(request: Request) {
  try {
    await authenticatedUser(request);
    return NextResponse.json({ mode: aiAvailable() ? "ai" : "manual" });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
