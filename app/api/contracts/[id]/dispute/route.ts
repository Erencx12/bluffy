import { NextResponse } from "next/server";
import { disputeOutcome } from "@/lib/contracts";
import { parseBody, routeError } from "@/lib/http";
import { assertSameOrigin, authenticatedUser } from "@/lib/security";
import { disputeSchema } from "@/lib/validation";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  try {
    assertSameOrigin(request);
    const user = await authenticatedUser(request);
    const { note, position } = await parseBody(request, disputeSchema);
    const { id } = await context.params;
    return NextResponse.json({ contract: await disputeOutcome(id, note, position, user) });
  } catch (error) {
    return routeError(error);
  }
}
