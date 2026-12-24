import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { ApiError, assertSameOrigin } from "@/lib/security";
import { parseBody, routeError } from "@/lib/http";
import { setupSchema } from "@/lib/validation";
import { PARTICIPANT_NAMES } from "@/lib/participants";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const { role, passcode } = await parseBody(request, setupSchema);
    const passwordHash = await bcrypt.hash(passcode, 12);

    const user = await prisma.$transaction(async (tx) => {
      const existing = await tx.user.findMany({ select: { role: true } });
      const expectedRole = existing.length === 0 ? "A" : existing.length === 1 && existing[0]?.role === "A" ? "B" : null;
      if (!expectedRole) throw new ApiError(409, "SETUP_COMPLETE", "Both BLUFFY accounts have already been initialized.");
      if (role !== expectedRole) {
        throw new ApiError(409, "SETUP_ORDER", `${PARTICIPANT_NAMES[expectedRole]} must establish a passcode next.`);
      }
      const email = role === "A" ? "user-a@ledger.local" : "user-b@ledger.local";
      const created = await tx.user.create({ data: {
        name: PARTICIPANT_NAMES[role],
        email,
        emailVerified: true,
        role,
      } });
      await tx.account.create({ data: {
        accountId: created.id,
        providerId: "credential",
        userId: created.id,
        password: passwordHash,
      } });
      return created;
    });
    return NextResponse.json({ ok: true, role: user.role }, { status: 201 });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      return NextResponse.json({ error: { code: "ACCOUNT_ALREADY_EXISTS", message: "That account has already been initialized." } }, { status: 409 });
    }
    return routeError(error);
  }
}
