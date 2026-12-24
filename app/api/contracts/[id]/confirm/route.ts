import { NextResponse } from "next/server";
import { confirmOutcome } from "@/lib/contracts";
import { routeError } from "@/lib/http";
import { assertSameOrigin, authenticatedUser } from "@/lib/security";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  try {
    assertSameOrigin(request);
    const user = await authenticatedUser(request);
    const { id } = await context.params;
    return NextResponse.json({ contract: await confirmOutcome(id, user) });
  } catch (error) {
    return routeError(error);
  }
}
