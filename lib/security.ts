import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";

export type AppUser = { id: string; name: string; role: "A" | "B" };

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export async function authenticatedUser(request: Request): Promise<AppUser> {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session?.user?.id) throw new ApiError(401, "UNAUTHENTICATED", "Please sign in to continue.");
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, name: true, role: true },
  });
  if (!user || (user.role !== "A" && user.role !== "B")) {
    throw new ApiError(401, "UNAUTHENTICATED", "Please sign in to continue.");
  }
  return user;
}

export function assertSameOrigin(request: Request): void {
  const rawOrigin = request.headers.get("origin");
  if (!rawOrigin) throw new ApiError(403, "ORIGIN_REQUIRED", "This request could not be verified.");

  let origin: string;
  try {
    origin = new URL(rawOrigin).origin;
  } catch {
    throw new ApiError(403, "INVALID_ORIGIN", "This request could not be verified.");
  }

  const allowed = new Set(
    [
      ...(process.env.APP_ALLOWED_ORIGINS ?? "").split(","),
      process.env.BETTER_AUTH_URL ?? "",
    ]
      .map((item) => item.trim())
      .filter(Boolean)
      .map((item) => {
        try {
          return new URL(item).origin;
        } catch {
          return "";
        }
      }),
  );
  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() || "https";
  if (forwardedHost) allowed.add(`${forwardedProto}://${forwardedHost}`);
  else {
    try {
      allowed.add(new URL(request.url).origin);
    } catch {
      // No fallback origin; fail closed below.
    }
  }
  if (!allowed.has(origin)) throw new ApiError(403, "ORIGIN_NOT_ALLOWED", "This request could not be verified.");
}

export function apiErrorResponse(error: unknown): NextResponse {
  if (error instanceof ApiError) {
    return NextResponse.json({ error: { code: error.code, message: error.message } }, { status: error.status });
  }
  return NextResponse.json(
    { error: { code: "INTERNAL_ERROR", message: "Something went wrong. Please try again." } },
    { status: 500 },
  );
}
