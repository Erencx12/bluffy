import { NextResponse } from "next/server";
import { deleteContract, editContract, getContract } from "@/lib/contracts";
import { parseBody, routeError } from "@/lib/http";
import { ApiError, assertSameOrigin, authenticatedUser, apiErrorResponse } from "@/lib/security";
import { contractEditSchema } from "@/lib/validation";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: RouteContext) {
  try {
    await authenticatedUser(request);
    const { id } = await context.params;
    const contract = await getContract(id);
    if (!contract) throw new ApiError(404, "NOT_FOUND", "That contract could not be found.");
    return NextResponse.json({ contract });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    assertSameOrigin(request);
    const user = await authenticatedUser(request);
    const input = await parseBody(request, contractEditSchema);
    const { id } = await context.params;
    return NextResponse.json({ contract: await editContract(id, input, user) });
  } catch (error) {
    return routeError(error);
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    assertSameOrigin(request);
    await authenticatedUser(request);
    const { id } = await context.params;
    await deleteContract(id);
    return NextResponse.json({ deleted: true });
  } catch (error) {
    return routeError(error);
  }
}
