import { NextResponse } from "next/server";
import { resolveDispute } from "@/lib/contracts";
import { parseBody, routeError } from "@/lib/http";
import { assertSameOrigin, authenticatedUser } from "@/lib/security";
import { resolutionSchema } from "@/lib/validation";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  try {
    assertSameOrigin(request);
    const user = await authenticatedUser(request);
    const input = await parseBody(request, resolutionSchema);
    const { id } = await context.params;
    return NextResponse.json({ contract: await resolveDispute(id, input.action, input.action === "propose" ? input.outcome : undefined, user) });
  } catch (error) {
    return routeError(error);
  }
}
