import { createHash } from "node:crypto";
import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { parseBody, routeError } from "@/lib/http";
import { ApiError, assertSameOrigin } from "@/lib/security";
import { passcodeEnrollmentSchema } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const input = await parseBody(request, passcodeEnrollmentSchema);
    const normalizedCode = input.setupCode.replace(/[\s-]/g, "").toUpperCase();
    const codeHash = createHash("sha256").update(normalizedCode).digest("hex");
    const passwordHash = await bcrypt.hash(input.passcode, 12);
    const now = new Date();

    await prisma.$transaction(async (tx) => {
      const enrollment = await tx.passcodeEnrollment.findUnique({ where: { role: input.role } });
      if (!enrollment || enrollment.codeHash !== codeHash || enrollment.redeemedAt || enrollment.expiresAt <= now) {
        throw new ApiError(401, "INVALID_SETUP_CODE", "That one-time setup code is invalid or expired.");
      }
      const redeemed = await tx.passcodeEnrollment.updateMany({
        where: { id: enrollment.id, role: input.role, codeHash, redeemedAt: null, expiresAt: { gt: now } },
        data: { redeemedAt: now },
      });
      if (redeemed.count !== 1) throw new ApiError(401, "INVALID_SETUP_CODE", "That one-time setup code is invalid or expired.");

      const user = await tx.user.findUnique({ where: { role: input.role }, select: { id: true } });
      if (!user) throw new ApiError(404, "ACCOUNT_NOT_FOUND", "That BLUFFY account could not be found.");
      const account = await tx.account.updateMany({
        where: { userId: user.id, providerId: "credential" },
        data: { password: passwordHash },
      });
      if (account.count !== 1) throw new ApiError(409, "CREDENTIAL_NOT_FOUND", "The passcode account could not be updated.");
      await tx.session.deleteMany({ where: { userId: user.id } });
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return routeError(error);
  }
}
