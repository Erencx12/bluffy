import { NextResponse } from "next/server";
import { proposeOutcome } from "@/lib/contracts";
import { parseBody, routeError } from "@/lib/http";
import { assertSameOrigin, authenticatedUser } from "@/lib/security";
import { proposalSchema } from "@/lib/validation";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  try {
    assertSameOrigin(request);
    const user = await authenticatedUser(request);
    const { status } = await parseBody(request, proposalSchema);
    const { id } = await context.params;
    return NextResponse.json({ contract: await proposeOutcome(id, status, user) });
  } catch (error) {
    return routeError(error);
  }
}
