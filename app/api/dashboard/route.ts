import { NextResponse } from "next/server";
import { getDashboardSummary } from "@/lib/contracts";
import { authenticatedUser, apiErrorResponse } from "@/lib/security";

export async function GET(request: Request) {
  try {
    await authenticatedUser(request);
    return NextResponse.json(await getDashboardSummary());
  } catch (error) {
    return apiErrorResponse(error);
  }
}
