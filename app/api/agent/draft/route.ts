import { NextResponse } from "next/server";
import { draftWithAI } from "@/lib/ai";
import { parseBody, routeError } from "@/lib/http";
import { assertSameOrigin, authenticatedUser } from "@/lib/security";
import { draftSchema } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    await authenticatedUser(request);
    const input = await parseBody(request, draftSchema);
    if (input.messages.at(-1)?.role !== "user" || input.messages.at(-1)?.content !== input.message) {
      return NextResponse.json({ error: { code: "INVALID_TURN", message: "The latest chat message could not be verified." } }, { status: 400 });
    }
    return NextResponse.json({ draft: await draftWithAI(input.messages), mode: "ai" });
  } catch (error) {
    return routeError(error);
  }
}
