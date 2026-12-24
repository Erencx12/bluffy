import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET() {
  const users = await prisma.user.findMany({ select: { role: true } });
  const roles = new Set(users.map((user) => user.role));
  const missingRoles = (["A", "B"] as const).filter((role) => !roles.has(role));
  return NextResponse.json({ setupComplete: missingRoles.length === 0, nextRole: missingRoles[0] ?? null });
}
