import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, apiErrorResponse } from "@/lib/security";

export async function parseBody<T extends z.ZodType>(request: Request, schema: T): Promise<z.infer<T>> {
  const value = await request.json().catch(() => null);
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    const message = parsed.error.issues.map((issue) => issue.message).slice(0, 3).join(" ");
    throw new ApiError(400, "INVALID_INPUT", message || "Check the submitted fields and try again.");
  }
  return parsed.data;
}

export async function routeError(error: unknown): Promise<NextResponse> {
  return apiErrorResponse(error);
}
