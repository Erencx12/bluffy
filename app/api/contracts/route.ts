import { NextResponse } from "next/server";
import { createContract, listContracts } from "@/lib/contracts";
import { parseBody, routeError } from "@/lib/http";
import { assertSameOrigin, authenticatedUser, apiErrorResponse } from "@/lib/security";
import { contractInputSchema } from "@/lib/validation";

export async function GET(request: Request) {
  try {
    await authenticatedUser(request);
    return NextResponse.json({ contracts: await listContracts() });
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const user = await authenticatedUser(request);
    const input = await parseBody(request, contractInputSchema);
    return NextResponse.json({ contract: await createContract(input, user) }, { status: 201 });
  } catch (error) {
    return routeError(error);
  }
}
