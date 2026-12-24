import { NextResponse } from "next/server";
import { authenticatedUser, apiErrorResponse } from "@/lib/security";

export async function GET(request: Request) {
  try {
    return NextResponse.json({ user: await authenticatedUser(request) });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
