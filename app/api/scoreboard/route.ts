import { NextResponse } from "next/server";
import { getScoreboard } from "@/lib/contracts";
import { authenticatedUser, apiErrorResponse } from "@/lib/security";

export async function GET(request: Request) {
  try {
    await authenticatedUser(request);
    return NextResponse.json({ scoreboard: await getScoreboard() });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
